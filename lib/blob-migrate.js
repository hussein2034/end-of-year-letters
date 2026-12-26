// One-way migration: legacy Vercel Blob (letters-private) -> current store
// (Supabase). Preserves pathnames exactly, so publish-token hashes, password
// hashes and PIN hashes carry over and old personal links keep working.
// Existing records in the new store are never overwritten (a re-registered
// account keeps its new password/letters); they are counted as skipped.
let blobSdk = null;
function sdk() { if (!blobSdk) blobSdk = require('@vercel/blob'); return blobSdk; }
function token() { return process.env.BLOB_READ_WRITE_TOKEN || undefined; }

async function listAll(prefix = '') {
  const out = []; let cursor;
  do {
    const r = await sdk().list({ prefix, cursor, limit: 1000, token: token() });
    out.push(...r.blobs); cursor = r.cursor;
    if (!r.hasMore) break;
  } while (cursor);
  return out;
}
async function getBlob(pathname) {
  try {
    const r = await sdk().get(pathname, { access: 'private', token: token() });
    if (!r || !r.stream) return null;
    return { body: Buffer.from(await new Response(r.stream).arrayBuffer()),
             contentType: (r.blob && r.blob.contentType) || 'application/octet-stream' };
  } catch (e) {
    if (/not.?found|404/i.test(String(e && e.message))) return null;
    throw e;
  }
}
const bucket = p => (p.split('/')[0] || 'other');
async function migrateAll(store, { dryRun = false } = {}) {
  const blobs = await listAll('');
  const summary = { total: blobs.length, bytes: 0, migrated: 0, skippedExisting: 0,
                    byPrefix: {}, dryRun };
  for (const b of blobs) {
    summary.bytes += b.size || 0;
    const k = bucket(b.pathname);
    summary.byPrefix[k] = (summary.byPrefix[k] || 0) + 1;
  }
  if (dryRun) {
    // Prove readability, not just listing: fetch one small JSON record.
    const sample = blobs.find(b => b.pathname.endsWith('.json') && (b.size || 0) < 200000);
    if (sample) {
      const got = await getBlob(sample.pathname);
      summary.sampleReadable = !!got;
      summary.sampleBytes = got ? got.body.length : 0;
    }
    return summary;
  }
  for (const b of blobs) {
    if (await store.get(b.pathname)) { summary.skippedExisting++; continue; }
    const got = await getBlob(b.pathname);
    if (!got) continue;
    await store.put(b.pathname, got.body, got.contentType);
    summary.migrated++;
  }
  return summary;
}
async function migratePaths(store, pathnames) {
  let migrated = 0;
  for (const p of pathnames) {
    if (await store.get(p)) continue;
    const got = await getBlob(p);
    if (!got) continue;
    await store.put(p, got.body, got.contentType);
    migrated++;
  }
  return migrated;
}
module.exports = { listAll, getBlob, migrateAll, migratePaths };
