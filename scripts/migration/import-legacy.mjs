#!/usr/bin/env node
// Import a legacy letters_store export into the revamp Supabase project.
//
//   node scripts/migration/import-legacy.mjs --input export.json            # dry run (default)
//   node scripts/migration/import-legacy.mjs --input export.json \
//        --manifest migration-output/manifest.json --apply                  # real import
//
// Dry run: transforms the export and prints/writes a summary plan (counts +
// warnings only — no message bodies, no emails in the plan file). No network.
//
// --apply requires SUPABASE_URL + SUPABASE_SECRET_KEY (server-only secret;
// never commit it). Behaviour:
//   * verifies the export against --manifest first, if one is given;
//   * creates/finds a Supabase Auth user per profile via the Admin API
//     (email confirmed, NO password set — legacy scrypt hashes are not
//     assumed importable; users set a new password via the reset flow);
//   * idempotent PostgREST upserts keyed by legacy/deterministic ids;
//   * uploads photo blobs present in the export to the private
//     letter-photos bucket (upsert, owner-uuid folder);
//   * NEVER deletes anything. Re-running converges to the same state.

import fs from 'node:fs';
import path from 'node:path';
import { decodeRow, transformLegacy, TABLE_FOR_KEY } from './transform.mjs';
import { verifyAgainstManifest } from './export-legacy.mjs';

function parseArgs(argv) {
  const args = {
    input: process.env.LEGACY_EXPORT,
    manifest: null,
    outDir: 'migration-output',
    apply: false,
    batchSize: 500,
    skipPhotos: false,
  };
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === '--input') args.input = argv[++i];
    else if (argv[i] === '--manifest') args.manifest = argv[++i];
    else if (argv[i] === '--out-dir') args.outDir = argv[++i];
    else if (argv[i] === '--apply') args.apply = true;
    else if (argv[i] === '--skip-photos') args.skipPhotos = true;
    else if (argv[i] === '--batch-size') args.batchSize = Math.max(1, Math.min(1000, Number(argv[++i]) || 500));
    else if (argv[i] === '--help') args.help = true;
    else { console.error(`Unknown argument: ${argv[i]}`); process.exit(2); }
  }
  return args;
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

class SupabaseRest {
  constructor(url, secretKey) {
    this.base = url.replace(/\/+$/, '');
    this.key = secretKey;
  }

  async request(method, pathname, { body, headers = {}, rawBody = false } = {}) {
    let lastError;
    for (let attempt = 0; attempt < 4; attempt++) {
      let res;
      try {
        res = await fetch(`${this.base}${pathname}`, {
          method,
          headers: {
            apikey: this.key,
            Authorization: `Bearer ${this.key}`,
            ...(rawBody ? {} : { 'Content-Type': 'application/json' }),
            ...headers,
          },
          body: body === undefined ? undefined : rawBody ? body : JSON.stringify(body),
        });
      } catch (err) {
        lastError = err;
        await sleep(500 * 2 ** attempt);
        continue;
      }
      if (res.status === 429 || res.status >= 500) {
        const retryAfter = Number(res.headers.get('retry-after'));
        lastError = new Error(`${method} ${pathname} -> ${res.status}`);
        await sleep(Number.isFinite(retryAfter) && retryAfter > 0 ? retryAfter * 1000 : 500 * 2 ** attempt);
        continue;
      }
      const text = await res.text();
      let json = null;
      try { json = text ? JSON.parse(text) : null; } catch { /* non-JSON body */ }
      return { status: res.status, ok: res.ok, json, text, headers: res.headers };
    }
    throw lastError ?? new Error(`${method} ${pathname} failed`);
  }

  /** Idempotent upsert. Returns { ok, error? }. */
  async upsert(table, rows, onConflict) {
    if (rows.length === 0) return { ok: true, count: 0 };
    const qs = onConflict ? `?on_conflict=${encodeURIComponent(onConflict)}` : '';
    const res = await this.request('POST', `/rest/v1/${table}${qs}`, {
      body: rows,
      headers: { Prefer: 'resolution=merge-duplicates,return=minimal' },
    });
    if (!res.ok) {
      return { ok: false, count: 0, error: `${table}: HTTP ${res.status} ${res.json?.message ?? res.text?.slice(0, 300) ?? ''}` };
    }
    return { ok: true, count: rows.length };
  }

  async select(table, query) {
    const res = await this.request('GET', `/rest/v1/${table}?${query}`);
    if (!res.ok) throw new Error(`select ${table}: HTTP ${res.status} ${res.json?.message ?? ''}`);
    return res.json ?? [];
  }

  async listAuthUsersByEmail() {
    const byEmail = new Map();
    for (let page = 1; ; page++) {
      const res = await this.request('GET', `/auth/v1/admin/users?page=${page}&per_page=200`);
      if (!res.ok) throw new Error(`list auth users: HTTP ${res.status} ${res.json?.message ?? ''}`);
      const users = res.json?.users ?? [];
      for (const u of users) if (u.email) byEmail.set(u.email.toLowerCase(), u.id);
      if (users.length < 200) break;
    }
    return byEmail;
  }

  async createAuthUser(email, displayName) {
    const res = await this.request('POST', '/auth/v1/admin/users', {
      body: {
        email,
        email_confirm: true,
        user_metadata: { display_name: displayName ?? undefined, migrated_from: 'letters_store' },
      },
    });
    if (res.ok && res.json?.id) return res.json.id;
    // Race / already exists: caller re-lists and looks the user up.
    const msg = res.json?.message ?? res.json?.msg ?? '';
    if (res.status === 422 || /already|exists|registered/i.test(msg)) return null;
    throw new Error(`create auth user for ${email}: HTTP ${res.status} ${msg}`);
  }

  async uploadPhoto(storagePath, bytes, mime) {
    const encoded = storagePath.split('/').map(encodeURIComponent).join('/');
    const res = await this.request('POST', `/storage/v1/object/letter-photos/${encoded}`, {
      body: bytes,
      rawBody: true,
      headers: { 'Content-Type': mime ?? 'application/octet-stream', 'x-upsert': 'true' },
    });
    return res.ok ? { ok: true } : { ok: false, error: `storage ${storagePath}: HTTP ${res.status} ${res.json?.message ?? ''}` };
  }
}

async function upsertInBatches(client, table, rows, onConflict, batchSize, report) {
  let done = 0;
  for (let i = 0; i < rows.length; i += batchSize) {
    const batch = rows.slice(i, i + batchSize);
    const result = await client.upsert(table, batch, onConflict);
    if (!result.ok) {
      report.failures.push(result.error);
      // Fall back to row-by-row so one bad row does not block the batch.
      for (const row of batch) {
        const single = await client.upsert(table, [row], onConflict);
        if (single.ok) done += 1;
        else report.failures.push(single.error);
      }
    } else {
      done += result.count;
    }
  }
  report.tables[table] = { attempted: rows.length, upserted: done };
  return done;
}

async function applyImport(client, data, rows, args) {
  const report = { tables: {}, failures: [], authUsersCreated: 0, authUsersExisting: 0, photosUploaded: 0, photosMissingBlob: 0 };

  // 1. Auth users + profiles + roles + legacy_id_map.
  const existing = await client.listAuthUsersByEmail();
  const uuidByLegacyUid = new Map();
  for (const profile of data.profiles) {
    let id = existing.get(profile.email);
    if (id) {
      report.authUsersExisting += 1;
    } else {
      id = await client.createAuthUser(profile.email, profile.display_name);
      if (!id) {
        const refreshed = await client.listAuthUsersByEmail();
        id = refreshed.get(profile.email);
      }
      if (!id) {
        report.failures.push(`auth user could not be created/found for legacy_uid ${profile.legacy_uid}`);
        continue;
      }
      existing.set(profile.email, id);
      report.authUsersCreated += 1;
    }
    uuidByLegacyUid.set(profile.legacy_uid, id);
  }

  const profileRows = data.profiles
    .filter((p) => uuidByLegacyUid.has(p.legacy_uid))
    .map((p) => ({
      id: uuidByLegacyUid.get(p.legacy_uid),
      legacy_uid: p.legacy_uid,
      email: p.email,
      display_name: p.display_name,
      username: p.username,
      bio: p.bio,
      visibility: p.visibility,
      allow_direct_letters: p.allow_direct_letters,
      allow_anonymous_direct: p.allow_anonymous_direct,
      direct_from: p.direct_from,
      last_active_at: p.last_active_at,
      created_at: p.created_at,
      updated_at: p.updated_at,
    }));
  await upsertInBatches(client, 'profiles', profileRows, 'id', args.batchSize, report);
  await upsertInBatches(
    client, 'user_roles',
    profileRows.map((p) => ({ user_id: p.id, role: 'user' })),
    'user_id,role', args.batchSize, report);
  await upsertInBatches(
    client, 'legacy_id_map',
    profileRows.map((p) => ({ legacy_uid: p.legacy_uid, email: p.email, new_user_id: p.id })),
    'legacy_uid', args.batchSize, report);

  const resolve = (legacyUid) => uuidByLegacyUid.get(legacyUid) ?? null;
  const letterOwner = new Map(data.letters.map((l) => [l.id, resolve(l.owner_legacy_uid)]));

  // 2. Letters and dependents (FK order).
  const letterRows = data.letters
    .filter((l) => resolve(l.owner_legacy_uid))
    .map((l) => ({
      id: l.id, legacy_id: l.legacy_id, owner_id: resolve(l.owner_legacy_uid),
      recipient_name: l.recipient_name, message: l.message, opening_style: l.opening_style,
      status: l.status, is_business: l.is_business, template_key: l.template_key,
      opened_at: l.opened_at, created_at: l.created_at, updated_at: l.updated_at,
    }));
  const importedLetterIds = new Set(letterRows.map((l) => l.id));
  await upsertInBatches(client, 'letters', letterRows, 'id', args.batchSize, report);
  await upsertInBatches(client, 'letter_links',
    data.letterLinks.filter((x) => importedLetterIds.has(x.letter_id)), 'id', args.batchSize, report);

  // 3. Photos: upload blobs (if present), then upsert metadata with the
  //    storage path rewritten to the new owner uuid folder.
  const blobByPath = new Map();
  for (const row of rows) {
    // Only decode photo rows: the full export is ~131MB of body_b64 and
    // decoding every JSON doc again here doubles peak memory.
    if (typeof row?.path !== 'string' || !row.path.startsWith('photos/')) continue;
    const d = decodeRow(row);
    if (d.bytes?.length) blobByPath.set(d.path, d.bytes);
  }
  const photoRows = [];
  for (const photo of data.letterPhotos) {
    if (!importedLetterIds.has(photo.letter_id)) continue;
    const ownerId = letterOwner.get(photo.letter_id);
    const fileName = photo.storage_path.split('/').pop();
    const storagePath = `${ownerId}/${photo.letter_id}/${fileName}`;
    const blob = photo.legacy_path ? blobByPath.get(photo.legacy_path) : null;
    if (photo.erased_at) {
      // Erased/expired pictures: keep metadata only, never re-upload a
      // blob the legacy retention policy already destroyed or expired.
      if (blob) report.photosErasedSkipped = (report.photosErasedSkipped ?? 0) + 1;
    } else if (!args.skipPhotos && blob) {
      const up = await client.uploadPhoto(storagePath, blob, photo.mime);
      if (up.ok) report.photosUploaded += 1;
      else report.failures.push(up.error);
    } else if (!blob) {
      report.photosMissingBlob += 1; // metadata kept; blob may arrive with the Blob-store recovery
    }
    photoRows.push({
      id: photo.id, letter_id: photo.letter_id, legacy_path: photo.legacy_path,
      storage_path: storagePath, mime: photo.mime,
      size_bytes: photo.size_bytes ?? (blob ? blob.length : null),
      caption: photo.caption, note: photo.note, sort_order: photo.sort_order,
      erased_at: photo.erased_at, created_at: photo.created_at,
    });
  }
  await upsertInBatches(client, 'letter_photos', photoRows, 'id', args.batchSize, report);

  // 4. Deliveries, replies, notifications, blocks, reports, push, business.
  await upsertInBatches(client, 'direct_deliveries',
    data.directDeliveries
      .filter((x) => importedLetterIds.has(x.letter_id) && resolve(x.recipient_legacy_uid))
      .map((x) => ({
        id: x.id, letter_id: x.letter_id, recipient_id: resolve(x.recipient_legacy_uid),
        anonymous: x.anonymous, state: x.state, sent_at: x.sent_at, opened_at: x.opened_at,
      })),
    'id', args.batchSize, report);
  await upsertInBatches(client, 'replies',
    data.replies.filter((x) => importedLetterIds.has(x.letter_id)), 'id', args.batchSize, report);
  await upsertInBatches(client, 'notifications',
    data.notifications
      .filter((x) => resolve(x.legacy_uid))
      .map((x) => ({
        id: x.id, user_id: resolve(x.legacy_uid), kind: x.kind, payload: x.payload,
        read_at: x.read_at, created_at: x.created_at,
      })),
    'id', args.batchSize, report);
  await upsertInBatches(client, 'blocks',
    data.blocks
      .filter((x) => resolve(x.blocker_legacy_uid) && resolve(x.blocked_legacy_uid))
      .map((x) => ({
        blocker_id: resolve(x.blocker_legacy_uid), blocked_id: resolve(x.blocked_legacy_uid),
        created_at: x.created_at,
      })),
    'blocker_id,blocked_id', args.batchSize, report);
  await upsertInBatches(client, 'reports', data.reports, 'id', args.batchSize, report);
  await upsertInBatches(client, 'push_subscriptions',
    data.pushSubscriptions
      .filter((x) => resolve(x.legacy_uid))
      .map((x) => ({
        id: x.id, user_id: resolve(x.legacy_uid), endpoint: x.endpoint,
        keys: x.keys, created_at: x.created_at,
      })),
    'id', args.batchSize, report);
  await upsertInBatches(client, 'business_usage',
    data.businessUsage
      .filter((x) => resolve(x.legacy_uid))
      .map((x) => ({ user_id: resolve(x.legacy_uid), month: x.month, sends: x.sends })),
    'user_id,month', args.batchSize, report);
  await upsertInBatches(client, 'released_usernames',
    data.releasedUsernames.map((x) => ({
      username: x.username,
      previous_user_id: x.previous_legacy_uid ? resolve(x.previous_legacy_uid) : null,
      released_at: x.released_at, hold_until: x.hold_until,
    })),
    'username', args.batchSize, report);

  // 5. Visits: no plain unique key for PostgREST on_conflict (expression
  //    index), so select-then-insert/patch. Idempotent: count only ever
  //    raised to the legacy value, never added twice, never lowered.
  let visitsDone = 0;
  for (const visit of data.visits) {
    const filters = [
      `day=eq.${visit.day}`,
      visit.country ? `country=eq.${encodeURIComponent(visit.country)}` : 'country=is.null',
      visit.region ? `region=eq.${encodeURIComponent(visit.region)}` : 'region=is.null',
      visit.city ? `city=eq.${encodeURIComponent(visit.city)}` : 'city=is.null',
      'select=id,count',
    ].join('&');
    try {
      const existingRows = await client.select('visits', filters);
      if (existingRows.length === 0) {
        const res = await client.request('POST', '/rest/v1/visits', { body: [visit] });
        if (!res.ok) report.failures.push(`visits insert: HTTP ${res.status}`);
        else visitsDone += 1;
      } else if (existingRows[0].count < visit.count) {
        const res = await client.request('PATCH', `/rest/v1/visits?id=eq.${existingRows[0].id}`, {
          body: { count: visit.count },
        });
        if (!res.ok) report.failures.push(`visits patch: HTTP ${res.status}`);
        else visitsDone += 1;
      } else {
        visitsDone += 1; // already at/above legacy count
      }
    } catch (err) {
      report.failures.push(`visits: ${err.message}`);
    }
  }
  report.tables.visits = { attempted: data.visits.length, upserted: visitsDone };

  return report;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help || !args.input) {
    console.error('Usage: import-legacy.mjs --input export.json [--manifest manifest.json] [--apply] [--skip-photos]');
    process.exit(args.help ? 0 : 2);
  }
  let parsed;
  try {
    parsed = JSON.parse(fs.readFileSync(args.input, 'utf8'));
  } catch (err) {
    console.error(`Cannot read/parse ${args.input}: ${err.message}`);
    process.exit(2);
  }
  const rows = Array.isArray(parsed) ? parsed : parsed?.rows;
  if (!Array.isArray(rows)) {
    console.error('Export must be a JSON array of {path, body_b64} rows (or {rows: [...]})');
    process.exit(2);
  }

  if (args.manifest) {
    const manifest = JSON.parse(fs.readFileSync(args.manifest, 'utf8'));
    const problems = verifyAgainstManifest(rows, manifest);
    if (problems.length) {
      for (const p of problems) console.error(`manifest check: ${p}`);
      console.error('Refusing to import: export does not match the manifest.');
      process.exit(1);
    }
    console.log('Manifest check passed.');
  }

  const data = transformLegacy(rows);
  const tableCounts = Object.fromEntries(
    Object.entries(TABLE_FOR_KEY).map(([key, table]) => [table, data.counts[key]]),
  );
  console.log('Transformed row counts:', JSON.stringify(tableCounts));
  console.log(`Warnings: ${data.warnings.length}; skipped: ${JSON.stringify(data.skipped)}`);
  for (const w of data.warnings.slice(0, 50)) console.warn(`warning: ${w}`);
  if (data.warnings.length > 50) console.warn(`…and ${data.warnings.length - 50} more warnings (see plan file)`);

  fs.mkdirSync(args.outDir, { recursive: true });
  const planPath = path.join(args.outDir, args.apply ? 'import-report.json' : 'import-plan.json');
  const plan = {
    generatedAt: new Date().toISOString(),
    mode: args.apply ? 'apply' : 'dry-run',
    source: path.basename(args.input),
    counts: tableCounts,
    skipped: data.skipped,
    warnings: data.warnings,
  };

  if (!args.apply) {
    fs.writeFileSync(planPath, JSON.stringify(plan, null, 2) + '\n');
    console.log(`DRY RUN: no network calls, no writes. Plan written to ${planPath}`);
    console.log('Re-run with --apply (and SUPABASE_URL + SUPABASE_SECRET_KEY set) only after backup + approval.');
    return;
  }

  const url = process.env.SUPABASE_URL;
  const secret = process.env.SUPABASE_SECRET_KEY;
  if (!url || !secret) {
    console.error('--apply requires SUPABASE_URL and SUPABASE_SECRET_KEY in the environment (server-only).');
    process.exit(2);
  }
  if (!/^https:\/\//.test(url) && !/^http:\/\/(localhost|127\.0\.0\.1)/.test(url)) {
    console.error('Refusing non-HTTPS SUPABASE_URL (localhost excepted).');
    process.exit(2);
  }

  console.log(`APPLY: importing into ${new URL(url).host} (upserts only, never deletes)…`);
  const client = new SupabaseRest(url, secret);
  const report = await applyImport(client, data, rows, args);
  plan.report = report;
  fs.writeFileSync(planPath, JSON.stringify(plan, null, 2) + '\n');
  console.log(JSON.stringify(report, null, 2));
  console.log(`Report written to ${planPath}`);
  if (report.failures.length) {
    console.error(`Import finished with ${report.failures.length} failure(s). Re-running is safe (idempotent).`);
    process.exit(1);
  }
  console.log('Import complete. Next: scripts/verification/reconcile.mjs');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  main().catch((err) => {
    console.error(err instanceof Error ? err.message : err);
    process.exit(1);
  });
}
