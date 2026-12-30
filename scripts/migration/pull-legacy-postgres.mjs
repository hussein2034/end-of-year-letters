#!/usr/bin/env node
// Pull the full legacy letters_store table over a direct Postgres
// connection (Supabase session pooler) into the export.json shape the
// other migration scripts consume: [{ path, body_b64, content_type,
// updated_at }, ...]. This avoids the dashboard SQL editor's 100-row
// export cap and any manual chunk downloads: one command, streamed to
// disk, in a single read-only REPEATABLE READ snapshot so live writes
// cannot tear the export.
//
// Setup (parent/browser, once):
//   1. Supabase dashboard -> legacy project -> Connect -> Session pooler:
//      copy the exact host (aws-<index>-<region>.pooler.supabase.com,
//      port 5432, user postgres.<project-ref>). The host cannot be
//      derived from the project ref alone.
//   2. Put the full URL in LEGACY_DB_URL in the shell environment only
//      (never in a file in this repo, never in chat):
//        LEGACY_DB_URL='postgresql://postgres.<ref>:<db-password>@aws-…pooler.supabase.com:5432/postgres?sslmode=require'
//      The database password in the directive PDF is exposed: use it
//      for this pull, then reset it in Dashboard -> Settings ->
//      Database. Resetting it does not affect the app's REST/RPC keys.
//   3. Install the pg driver somewhere throwaway:
//        npm install --prefix /tmp/letters-pg pg
//        PG_MODULE=/tmp/letters-pg/node_modules/pg/lib/index.js \
//        LEGACY_DB_URL=… node scripts/migration/pull-legacy-postgres.mjs \
//          --out migration-output/legacy-export.json
//
// The export file contains secret-bearing docs (users passHash,
// push/vapid.json, password-resets/): treat it as a secret, keep it in
// migration-output/ (gitignored), delete it after import + reconcile.
//
// Read-only: this script only runs SELECTs inside a read-only
// transaction. It never logs the connection string or password.

import fs from 'node:fs';
import path from 'node:path';

function parseArgs(argv) {
  const args = { out: 'migration-output/legacy-export.json', pageSize: 500 };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--out') args.out = argv[++i];
    else if (argv[i] === '--page-size') args.pageSize = Math.max(1, Math.min(2000, Number(argv[++i]) || 500));
    else if (argv[i] === '--help') args.help = true;
    else { console.error(`Unknown argument: ${argv[i]}`); process.exit(2); }
  }
  return args;
}

async function loadPg() {
  const spec = process.env.PG_MODULE || 'pg';
  try {
    const mod = await import(spec);
    return mod.default ?? mod;
  } catch {
    console.error(
      'Cannot load the "pg" driver. Install it throwaway and point PG_MODULE at it:\n' +
      '  npm install --prefix /tmp/letters-pg pg\n' +
      '  PG_MODULE=/tmp/letters-pg/node_modules/pg/lib/index.js LEGACY_DB_URL=… node scripts/migration/pull-legacy-postgres.mjs',
    );
    process.exit(2);
  }
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.error('Usage: LEGACY_DB_URL=… node scripts/migration/pull-legacy-postgres.mjs [--out legacy-export.json] [--page-size 500]');
    process.exit(0);
  }
  const url = process.env.LEGACY_DB_URL;
  if (!url) {
    console.error('Set LEGACY_DB_URL to the legacy project session-pooler connection string (env only, never a file).');
    process.exit(2);
  }
  let host = '(unparseable)';
  try { host = new URL(url).host; } catch { /* keep generic */ }
  if (!host.includes('pooler.supabase.com')) {
    console.warn(`warning: LEGACY_DB_URL host is ${host}, not a Supabase pooler host. ` +
      'Direct db.<ref>.supabase.co is IPv6-only on most plans; session pooler (port 5432) is preferred.');
  }

  const pg = await loadPg();
  const client = new pg.Client({
    connectionString: url,
    ssl: { rejectUnauthorized: false },
    statement_timeout: 120000,
  });
  await client.connect();
  console.log(`Connected to ${host}; pulling letters_store (read-only snapshot)…`);

  fs.mkdirSync(path.dirname(path.resolve(args.out)), { recursive: true });
  const out = fs.createWriteStream(args.out, { mode: 0o600 });
  const write = (chunk) => new Promise((resolve, reject) => {
    if (out.write(chunk)) resolve();
    else { out.once('drain', resolve); out.once('error', reject); }
  });

  let total = 0;
  let totalB64 = 0;
  const counts = {};
  try {
    await client.query('BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY');
    const agg = await client.query(
      'SELECT count(*)::bigint AS rows, coalesce(sum(length(body_b64)),0)::bigint AS b64_bytes FROM public.letters_store',
    );
    const expectedRows = Number(agg.rows[0].rows);
    const expectedB64 = Number(agg.rows[0].b64_bytes);
    console.log(`Snapshot: ${expectedRows} rows, ${expectedB64} body_b64 chars. Streaming…`);

    await write('[\n');
    let lastPath = '';
    let first = true;
    for (;;) {
      // Keyset pagination on the primary key: stable inside the snapshot,
      // no OFFSET scan, bounded memory (one page at a time).
      const page = await client.query(
        `SELECT path, body_b64, content_type, updated_at
           FROM public.letters_store
          WHERE path > $1
          ORDER BY path ASC
          LIMIT $2`,
        [lastPath, args.pageSize],
      );
      if (page.rows.length === 0) break;
      for (const row of page.rows) {
        const record = {
          path: row.path,
          body_b64: row.body_b64,
          content_type: row.content_type,
          updated_at: row.updated_at instanceof Date ? row.updated_at.toISOString() : row.updated_at,
        };
        await write(`${first ? '' : ',\n'}${JSON.stringify(record)}`);
        first = false;
        total += 1;
        totalB64 += row.body_b64?.length ?? 0;
        const prefix = row.path.split('/')[0];
        counts[prefix] = (counts[prefix] ?? 0) + 1;
        lastPath = row.path;
      }
      console.log(`  …${total}/${expectedRows} rows`);
      if (page.rows.length < args.pageSize) break;
    }
    await write('\n]\n');
    await client.query('COMMIT');

    if (total !== expectedRows || totalB64 !== expectedB64) {
      console.error(`MISMATCH: wrote ${total} rows / ${totalB64} b64 chars, snapshot said ${expectedRows} / ${expectedB64}. Do not import this file.`);
      process.exitCode = 1;
    } else {
      console.log(`Wrote ${total} rows to ${args.out} (mode 600). Counts by prefix: ${JSON.stringify(counts)}`);
      console.log('Next: node scripts/migration/export-legacy.mjs --input ' + args.out);
      console.log('Then reset the legacy database password (it was exposed in the directive PDF).');
    }
  } catch (err) {
    try { await client.query('ROLLBACK'); } catch { /* already closed */ }
    console.error(`Pull failed: ${err instanceof Error ? err.message : err}`);
    console.error('Partial output may exist; do not import it. Re-running is safe (read-only).');
    process.exitCode = 1;
  } finally {
    out.end();
    await client.end().catch(() => {});
  }
}

main().catch((err) => {
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
