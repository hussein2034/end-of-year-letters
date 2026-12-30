#!/usr/bin/env node
// Reconcile legacy export vs the revamp database.
//
//   # Expected counts from the export itself (transform), actual from REST:
//   SUPABASE_URL=... SUPABASE_SECRET_KEY=... \
//     node scripts/verification/reconcile.mjs --input export.json --from-rest
//
//   # Expected from manifest prefixes (approximate), actual from a counts file:
//   node scripts/verification/reconcile.mjs \
//     --manifest migration-output/manifest.json --counts migration-output/new-counts.json
//
// Counts file shape: flat { "profiles": 261, "letters": 400, ... } or
// { "counts": { ... } }. Table names are relational (profiles, letters,
// letter_links, letter_photos, direct_deliveries, replies, notifications,
// blocks, reports, push_subscriptions, business_usage, visits,
// released_usernames, legacy_id_map).
//
// Exit 1 on any critical mismatch (missing rows). Extra rows in the new DB
// are reported as warnings, not failures (new signups after import are
// legitimate) unless --strict is passed.

import fs from 'node:fs';
import { transformLegacy, TABLE_FOR_KEY } from '../migration/transform.mjs';
import { verifyAgainstManifest } from '../migration/export-legacy.mjs';

// Legacy prefix -> relational table, for manifest-only mode. Approximate:
// e.g. profiles/ docs merge into users, photos/ rows merge with embedded
// photo metadata. Prefer --input mode for an exact expectation.
const PREFIX_TO_TABLE = {
  users: 'profiles',
  letters: 'letters',
  tokens: 'letter_links', // live links only; revoked tombstones excluded
  reports: 'reports',
  notifications: 'notifications',
  blocks: 'blocks',
  inbox: 'direct_deliveries', // approximate: duplicate deliveries merge
  'push-subs': 'push_subscriptions',
  'released-usernames': 'released_usernames',
};

function parseArgs(argv) {
  const args = {
    input: process.env.LEGACY_EXPORT,
    manifest: null,
    counts: process.env.NEW_COUNTS,
    fromRest: false,
    strict: false,
    json: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input') args.input = argv[++i];
    else if (argv[i] === '--manifest') args.manifest = argv[++i];
    else if (argv[i] === '--counts') args.counts = argv[++i];
    else if (argv[i] === '--from-rest') args.fromRest = true;
    else if (argv[i] === '--strict') args.strict = true;
    else if (argv[i] === '--json') args.json = true;
    else if (argv[i] === '--help') args.help = true;
    else { console.error(`Unknown argument: ${argv[i]}`); process.exit(2); }
  }
  return args;
}

async function restDuplicateLegacyIds(base, key, table) {
  // Page through legacy_id values and look for duplicates (should be unique).
  const seen = new Map();
  const duplicates = [];
  const pageSize = 1000;
  for (let from = 0; ; from += pageSize) {
    const res = await fetch(
      `${base}/rest/v1/${table}?select=legacy_id&legacy_id=not.is.null&order=legacy_id`,
      {
        headers: {
          apikey: key,
          Authorization: `Bearer ${key}`,
          Range: `${from}-${from + pageSize - 1}`,
        },
      },
    );
    if (!res.ok) throw new Error(`legacy_id scan ${table}: HTTP ${res.status}`);
    const rows = await res.json();
    for (const row of rows) {
      if (seen.has(row.legacy_id)) duplicates.push(row.legacy_id);
      seen.set(row.legacy_id, true);
    }
    if (rows.length < pageSize) break;
  }
  return duplicates;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || (!args.input && !args.manifest) || (!args.fromRest && !args.counts)) {
    console.error(
      'Usage: reconcile.mjs (--input export.json | --manifest manifest.json) ' +
        '(--from-rest | --counts new-counts.json) [--strict] [--json]',
    );
    process.exit(args.help ? 0 : 2);
  }

  // ---- expected ----------------------------------------------------------
  let expected = {};
  let approximate = false;
  let transformWarnings = [];
  if (args.input) {
    const parsed = JSON.parse(fs.readFileSync(args.input, 'utf8'));
    const rows = Array.isArray(parsed) ? parsed : parsed?.rows;
    if (!Array.isArray(rows)) {
      console.error('Export must be a JSON array of {path, body_b64} rows');
      process.exit(2);
    }
    if (args.manifest) {
      const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
      const problems = verifyAgainstManifest(rows, manifest);
      if (problems.length) {
        for (const p of problems) console.error(`manifest check: ${p}`);
        process.exit(1);
      }
    }
    const data = transformLegacy(rows);
    transformWarnings = data.warnings;
    expected = Object.fromEntries(
      Object.entries(TABLE_FOR_KEY).map(([key, table]) => [table, data.counts[key]]),
    );
    expected.legacy_id_map = data.counts.profiles;
    expected.user_roles = data.counts.profiles; // at least the 'user' role per profile
  } else {
    const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
    approximate = true;
    for (const [prefix, table] of Object.entries(PREFIX_TO_TABLE)) {
      if (manifest.counts?.[prefix] !== undefined) expected[table] = manifest.counts[prefix];
    }
    if (Object.keys(expected).length === 0) {
      console.error('Manifest has no recognisable prefix counts');
      process.exit(2);
    }
  }

  // ---- actual --------------------------------------------------------------
  let actual = {};
  const duplicateFindings = [];
  if (args.fromRest) {
    const url = process.env.SUPABASE_URL;
    const secret = process.env.SUPABASE_SECRET_KEY;
    if (!url || !secret) {
      console.error('--from-rest requires SUPABASE_URL and SUPABASE_SECRET_KEY');
      process.exit(2);
    }
    const base = url.replace(/\/+$/, '');
    for (const table of Object.keys(expected)) {
      // visits/business_usage/blocks have no `id` column; count via a real column.
      const column = { visits: 'day', business_usage: 'month', blocks: 'blocker_id', user_roles: 'user_id', legacy_id_map: 'legacy_uid', released_usernames: 'username' }[table] ?? 'id';
      const res = await fetch(`${base}/rest/v1/${table}?select=${column}`, {
        method: 'HEAD',
        headers: { apikey: secret, Authorization: `Bearer ${secret}`, Prefer: 'count=exact' },
      });
      if (!res.ok) throw new Error(`count ${table}: HTTP ${res.status}`);
      const total = res.headers.get('content-range')?.split('/')[1];
      if (total === undefined || total === '*') throw new Error(`count ${table}: no content-range total`);
      actual[table] = Number(total);
    }
    for (const table of ['letters', 'reports']) {
      const dups = await restDuplicateLegacyIds(base, secret, table);
      if (dups.length) duplicateFindings.push({ table, duplicates: dups.slice(0, 20), total: dups.length });
    }
  } else {
    const parsed = JSON.parse(fs.readFileSync(args.counts, 'utf8'));
    actual = parsed?.counts && typeof parsed.counts === 'object' ? parsed.counts : parsed;
  }

  // ---- compare ---------------------------------------------------------------
  const rows = [];
  let critical = 0;
  let warnings = 0;
  for (const [table, exp] of Object.entries(expected)) {
    const act = actual[table];
    let status;
    if (act === undefined) {
      status = 'MISSING-COUNT';
      critical += 1;
    } else if (act < exp) {
      status = 'MISMATCH (rows missing)';
      critical += 1;
    } else if (act > exp) {
      // user_roles legitimately exceeds profiles once admins are granted.
      status = table === 'user_roles' ? 'OK (extra roles, e.g. admin)' : 'EXTRA ROWS';
      if (status === 'EXTRA ROWS') {
        if (args.strict) critical += 1;
        else warnings += 1;
      }
    } else {
      status = 'OK';
    }
    rows.push({ table, expected: exp, actual: act ?? null, status });
  }
  for (const finding of duplicateFindings) {
    critical += 1;
    rows.push({
      table: `${finding.table}.legacy_id`,
      expected: 'unique',
      actual: `${finding.total} duplicate(s): ${finding.duplicates.join(', ')}`,
      status: 'MISMATCH (duplicates)',
    });
  }

  if (args.json) {
    console.log(JSON.stringify({ approximate, critical, warnings, rows, transformWarnings }, null, 2));
  } else {
    if (approximate) {
      console.log('Note: expected counts derived from manifest prefixes (approximate). Use --input for exact transform-based counts.');
    }
    const width = Math.max(...rows.map((r) => r.table.length), 5);
    for (const r of rows) {
      console.log(
        `${r.table.padEnd(width)}  expected ${String(r.expected).padStart(6)}  actual ${String(r.actual ?? '—').padStart(6)}  ${r.status}`,
      );
    }
    if (transformWarnings.length) {
      console.log(`Transform warnings during expectation build: ${transformWarnings.length} (inspect import plan)`);
    }
    console.log(
      critical === 0
        ? `Reconciliation PASSED${warnings ? ` with ${warnings} warning(s)` : ''}.`
        : `Reconciliation FAILED: ${critical} critical mismatch(es), ${warnings} warning(s).`,
    );
  }
  process.exit(critical ? 1 : 0);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
