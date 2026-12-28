// Storage: Supabase (preferred, private table via service role) ->
// Vercel Blob private (legacy; Hobby quota suspension took it offline) ->
// local fs for tests/dev. Every record is private; nothing publicly readable.
const fs = require('fs');
const path = require('path');

const useSupabase = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY);
const useRpc = () => !!(process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY && process.env.LETTERS_STORE_SECRET);
async function rpc(action, fields) {
  // Dual-secret window for rotation: primary LETTERS_STORE_SECRET, falling
  // back to LETTERS_STORE_SECRET_OLD only on a forbidden response, so the
  // SQL hash and the env var can be swapped in either order with no downtime.
  const secrets = [process.env.LETTERS_STORE_SECRET, process.env.LETTERS_STORE_SECRET_OLD].filter(Boolean);
  let lastStatus = 0;
  for (const secret of secrets) {
    const r = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/rpc/letters_store_op`, {
      method: 'POST',
      headers: { apikey: process.env.SUPABASE_ANON_KEY,
        Authorization: `Bearer ${process.env.SUPABASE_ANON_KEY}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ p_secret: secret, p_action: action, ...fields }),
    });
    if (r.ok) { const text = await r.text(); return text ? JSON.parse(text) : null; }
    lastStatus = r.status;
    if (r.status !== 400 && r.status !== 401 && r.status !== 403) break;
  }
  throw new Error(`Supabase RPC ${action} failed (${lastStatus})`);
}
const useBlob = () => !!process.env.BLOB_READ_WRITE_TOKEN;
let blob = null;
function B() { if (!blob) blob = require('@vercel/blob'); return blob; }
const root = () => process.env.LETTERS_DATA_DIR || path.join(process.cwd(), '.data');
const TABLE = process.env.LETTERS_STORE_TABLE || 'letters_store';

async function sb(method, query, body, extraHeaders) {
  const r = await fetch(`${process.env.SUPABASE_URL.replace(/\/$/, '')}/rest/v1/${TABLE}${query}`, {
    method,
    headers: {
      apikey: process.env.SUPABASE_SERVICE_ROLE_KEY,
      Authorization: `Bearer ${process.env.SUPABASE_SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...(extraHeaders || {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (!r.ok) throw new Error(`Supabase store ${method} failed (${r.status})`);
  const text = await r.text();
  return text ? JSON.parse(text) : null;
}

async function put(pathname, body, contentType) {
  if (useRpc()) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    await rpc('put', { p_path: pathname, p_body_b64: buf.toString('base64'),
      p_content_type: contentType || 'application/json' });
  } else if (useSupabase()) {
    const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
    await sb('POST', '', [{
      path: pathname, body_b64: buf.toString('base64'),
      content_type: contentType || 'application/json', updated_at: new Date().toISOString(),
    }], { Prefer: 'resolution=merge-duplicates,return=minimal' });
  } else if (useBlob()) {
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
// Insert-only write (upsert: false): returns true if this call created the
// record, false if it already existed, null if the active backend cannot
// do an atomic insert (RPC put always upserts; fixing that would need SQL,
// which is out of scope). With SUPABASE_SERVICE_ROLE_KEY present, PostgREST
// ignore-duplicates on the path primary key is the atomic insert.
async function putIfAbsent(pathname, body, contentType) {
  const buf = Buffer.isBuffer(body) ? body : Buffer.from(String(body));
  if (useSupabase()) {
    const rows = await sb('POST', '', [{
      path: pathname, body_b64: buf.toString('base64'),
      content_type: contentType || 'application/json', updated_at: new Date().toISOString(),
    }], { Prefer: 'resolution=ignore-duplicates,return=representation' });
    return Array.isArray(rows) && rows.length > 0;
  }
  if (useRpc()) return null;
  if (useBlob()) {
    try {
      await B().put(pathname, body, { access: 'private', addRandomSuffix: false,
        allowOverwrite: false, contentType: contentType || 'application/json' });
      return true;
    } catch (e) { if (/exist|overwrite|conflict/i.test(String(e && e.message))) return false; throw e; }
  }
  const f = path.join(root(), pathname);
  fs.mkdirSync(path.dirname(f), { recursive: true });
  try { fs.writeFileSync(f, body, { flag: 'wx' }); return true; }
  catch (e) { if (e.code === 'EEXIST') return false; throw e; }
}
async function get(pathname) {
  if (useRpc()) {
    const row = await rpc('get', { p_path: pathname });
    return row && row.body_b64 ? Buffer.from(row.body_b64, 'base64') : null;
  }
  if (useSupabase()) {
    const rows = await sb('GET', `?path=eq.${encodeURIComponent(pathname)}&select=body_b64`);
    return rows && rows[0] ? Buffer.from(rows[0].body_b64, 'base64') : null;
  }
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
  if (useRpc()) return (await rpc('list', { p_prefix: prefix })) || [];
  if (useSupabase()) {
    const rows = await sb('GET',
      `?path=like.${encodeURIComponent(prefix + '*')}&select=path&order=path.asc&limit=10000`);
    return (rows || []).map(r => r.path);
  }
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
  if (useRpc()) { try { await rpc('del', { p_path: pathname }); } catch (e) {} }
  else if (useSupabase()) { try { await sb('DELETE', `?path=eq.${encodeURIComponent(pathname)}`); } catch (e) {} }
  else if (useBlob()) { try { await B().del(pathname); } catch (e) {} }
  else { try { fs.unlinkSync(path.join(root(), pathname)); } catch (e) {} }
}
const putJSON = (p, o) => put(p, JSON.stringify(o), 'application/json');
async function getJSON(p) { const b = await get(p); return b ? JSON.parse(b.toString('utf8')) : null; }

module.exports = { put, putIfAbsent, get, list, del, putJSON, getJSON, useBlob, useSupabase, useRpc };
