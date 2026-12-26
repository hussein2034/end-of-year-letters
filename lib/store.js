// Storage: Vercel Blob (private) in production, local fs for tests/dev.
// Every record is a private blob; nothing here is publicly readable.
const fs = require('fs');
const path = require('path');

const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
let blob = null;
function B() { if (!blob) blob = require('@vercel/blob'); return blob; }
const root = () => process.env.LETTERS_DATA_DIR || path.join(process.cwd(), '.data');

async function put(pathname, body, contentType) {
  if (useBlob()) {
    await B().put(pathname, body, {
      access: 'private', addRandomSuffix: false, allowOverwrite: true,
      contentType: contentType || 'application/json',
    });
  } else {
    const f = path.join(root(), pathname);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, body);
  }
}
async function get(pathname) {
  if (useBlob()) {
    try {
      const r = await B().get(pathname, { access: 'private' });
      if (!r || !r.stream) return null;
      return Buffer.from(await new Response(r.stream).arrayBuffer());
    } catch (e) { if (/not.?found|404/i.test(String(e && e.message))) return null; throw e; }
  }
  const f = path.join(root(), pathname);
  return fs.existsSync(f) ? fs.readFileSync(f) : null;
}
async function list(prefix) {
  if (useBlob()) {
    const out = []; let cursor;
    do {
      const r = await B().list({ prefix, cursor, limit: 1000 });
      out.push(...r.blobs.map(b => b.pathname)); cursor = r.cursor;
      if (!r.hasMore) break;
    } while (cursor);
    return out;
  }
  const dir = path.join(root(), prefix);
  if (!fs.existsSync(dir)) return [];
  const walk = d => fs.readdirSync(d, { withFileTypes: true }).flatMap(e =>
    e.isDirectory() ? walk(path.join(d, e.name)) : [path.relative(root(), path.join(d, e.name))]);
  return walk(dir);
}
async function del(pathname) {
  if (useBlob()) { try { await B().del(pathname); } catch (e) {} }
  else { try { fs.unlinkSync(path.join(root(), pathname)); } catch (e) {} }
}
const putJSON = (p, o) => put(p, JSON.stringify(o), 'application/json');
async function getJSON(p) { const b = await get(p); return b ? JSON.parse(b.toString('utf8')) : null; }

module.exports = { put, get, list, del, putJSON, getJSON, useBlob };
