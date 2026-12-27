// End-of-Year Letters API. All content checks happen server-side.
// Recipient initial payload contains NO letter content.
const crypto = require('crypto');
const store = require('../lib/store');
const blobMigrate = require('../lib/blob-migrate');

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'husseinkuti2020@gmail.com').toLowerCase();
// Fail closed: a missing SESSION_SECRET in production must never fall back
// to a known dev secret (sessions/photo links would be forgeable).
const SECRET = () => {
  if (process.env.SESSION_SECRET) return process.env.SESSION_SECRET;
  if (process.env.NODE_ENV === 'production') throw new Error('SESSION_SECRET is not configured');
  return 'dev-only-secret-change-me';
};
const MAX_PHOTO = 8 * 1024 * 1024; // after client-side compression
// Reasonable per-account caps (storage-abuse guard, generous for real users)
const MAX_LETTERS_PER_USER = 200;
const MAX_PHOTO_BYTES_PER_USER = 200 * 1024 * 1024;
const MAX_REPLIES_PER_LETTER = 200;
const MAX_REPORTS_PER_LETTER = 50;
const TYPES = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif' };

const sha = s => crypto.createHash('sha256').update(String(s)).digest('hex');
const hmac = s => crypto.createHmac('sha256', SECRET()).update(String(s)).digest('base64url');
const norm = s => String(s || '').trim().toLowerCase().replace(/\s+/g, ' ');
const id = () => crypto.randomBytes(12).toString('base64url');

function hashSecret(secret) { // scrypt, for passwords
  const salt = crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(secret), salt, 64).toString('hex');
  return `scrypt:${salt}:${hash}`;
}
// Precomputed scrypt hash for timing-equalising dummy verifies.
const DUMMY_HASH = 'scrypt:00000000000000000000000000000000:' +
  crypto.scryptSync('dummy-password-for-timing', '00000000000000000000000000000000', 64).toString('hex');
// Password-reset email via Resend when RESEND_API_KEY is configured.
// Without a provider the token flow still works but nothing is delivered —
// configure RESEND_API_KEY + RESET_FROM_EMAIL to enable sending.
async function sendResetEmail(email, token) {
  const key = process.env.RESEND_API_KEY;
  if (!key) return false;
  const base = (process.env.APP_BASE_URL || 'https://end-of-year-letters.vercel.app').replace(/\/$/, '');
  const link = `${base}/#/reset/${token}`;
  try {
    const r = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        from: process.env.RESET_FROM_EMAIL || 'End-of-Year Letters <onboarding@resend.dev>',
        to: [email],
        subject: 'Reset your End-of-Year Letters password',
        text: `Someone asked to reset the password for this account.\n\nReset it here (link expires in 1 hour):\n${link}\n\nIf this wasn't you, ignore this email — your password stays the same.`,
      }),
    });
    return r.ok;
  } catch (e) { return false; }
}
function verifySecret(secret, stored) {
  if (!stored) return false;
  const [, salt, hash] = stored.split(':');
  const calc = crypto.scryptSync(String(secret), salt, 64);
  return crypto.timingSafeEqual(calc, Buffer.from(hash, 'hex'));
}
function sessionCookie(user) {
  const days = user.email === ADMIN_EMAIL ? 7 : 30; // shorter admin session
  const payload = Buffer.from(JSON.stringify({ uid: user.id, email: user.email, name: user.displayName || null,
    tv: user.tokenVersion || 0, exp: Date.now() + days * 864e5 })).toString('base64url');
  return `session=${payload}.${hmac(payload)}; HttpOnly; Path=/; Max-Age=${days * 86400}; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}
const clearCookie = () => `session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
function sessionPayload(req) {
  const m = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || !sig) return null;
  const expected = hmac(payload);
  if (sig.length !== expected.length ||
      !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))) return null;
  try { const u = JSON.parse(Buffer.from(payload, 'base64url').toString()); return u.exp > Date.now() ? u : null; }
  catch (e) { return null; }
}
// Revocable sessions: the cookie is only a claim — the user record must
// still exist and its tokenVersion must match. Logout, password
// change/reset and account deletion bump/remove it, killing copied cookies.
// Legacy cookies without tv count as tv 0, matching un-bumped records.
async function currentUser(req) {
  const p = sessionPayload(req);
  if (!p || !p.email) return null;
  const user = await store.getJSON(userPath(p.email));
  if (!user || user.id !== p.uid) return null;
  if ((user.tokenVersion || 0) !== (p.tv || 0)) return null;
  return { uid: user.id, email: user.email, name: user.displayName || null, record: user };
}
// Trusted client IP: Vercel overwrites x-vercel-forwarded-for / x-real-ip at
// the edge; a client-supplied X-Forwarded-For is never trusted first.
function clientIp(req) {
  const h = req.headers || {};
  const first = v => String(v || '').split(',')[0].trim();
  return first(h['x-vercel-forwarded-for']) || first(h['x-real-ip']) ||
    (process.env.NODE_ENV === 'production' ? '' : first(h['x-forwarded-for'])) ||
    (req.socket && req.socket.remoteAddress) || 'unknown';
}
// Store-backed fixed-window rate limit. Counter races can admit a few extra
// in parallel, but sequential abuse (credential stuffing, spam) is throttled.
// Keys are hashed; no raw IP/email is stored.
async function rateLimit(kind, key, limit, windowMs) {
  const win = Math.floor(Date.now() / windowMs);
  const path = `ratelimit/${kind}/${sha(key).slice(0, 32)}/${win}.json`;
  const cur = await store.getJSON(path);
  const count = (cur && cur.count || 0) + 1;
  if (count > limit) return { ok: false, retryAfter: Math.ceil(((win + 1) * windowMs - Date.now()) / 1000) };
  await store.putJSON(path, { count, window: win });
  return { ok: true };
}
const tooMany = (res, rl, msg) => send(res, 429,
  { error: msg || 'Too many tries. Wait a few minutes and try again.', code: 'RATE_LIMIT' },
  rl && rl.retryAfter ? { 'Retry-After': String(rl.retryAfter) } : undefined);
// CSRF defence-in-depth (on top of SameSite=Lax): state-changing requests
// must be JSON and, when an Origin is present, same-origin.
function csrfOk(req) {
  if (!['POST', 'PUT', 'DELETE', 'PATCH'].includes(req.method)) return true;
  const ct = String(req.headers['content-type'] || '');
  if (ct && !/^application\/json\b/i.test(ct)) return false;
  const origin = req.headers.origin;
  if (origin) {
    try {
      const host = req.headers['x-forwarded-host'] || req.headers.host;
      if (new URL(origin).host !== host) return false;
    } catch (e) { return false; }
  }
  return true;
}
function send(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers || {}));
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 12 * 1024 * 1024) reject(new Error('too-large')); else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); }
      catch (e) { const err = new Error('bad-json'); err.code = 'BAD_JSON'; reject(err); } });
    req.on('error', reject);
  });
}
const userPath = email => `users/${sha(norm(email))}.json`;
const letterPath = lid => `letters/${lid}.json`;
async function ownLetter(req, res, lid) {
  const u = await currentUser(req);
  if (!u) { send(res, 401, { error: 'Log in first.' }); return null; }
  const letter = await store.getJSON(letterPath(lid));
  if (!letter || letter.ownerId !== u.uid) { send(res, 404, { error: 'Letter not found.' }); return null; }
  return { u, letter };
}
function tokenHashes(l) {
  return [...new Set([l.tokenHash, ...(Array.isArray(l.tokenHashes) ? l.tokenHashes : [])].filter(Boolean))];
}
function isPublished(l) { return tokenHashes(l).length > 0; }
function publicLetter(l) { // owner view, never includes hashes
  const { pinHash, tokenHash, tokenHashes: _th, attempts, ...rest } = l;
  return { ...rest, published: isPublished(l) };
}
function sniff(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50) return 'image/png';
  if (buf.toString('ascii', 0, 4) === 'GIF8') return 'image/gif';
  if (buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') return 'image/webp';
  if (buf.toString('ascii', 4, 8) === 'ftyp' &&
      /^(heic|heix|hevc|hevx|mif1|mif2|msf1|heim|heis|hevm|hevs)$/.test(buf.toString('ascii', 8, 12))) return 'image/heic';
  return null;
}
function photoSig(letterId, photoId, exp) { return hmac(`photo:${letterId}:${photoId}:${exp}`); }
// Strip metadata server-side (direct-API uploads bypass client resize):
// JPEG APP1/APP0-APP15 segments (EXIF incl. GPS, XMP), PNG text/eXIf
// chunks, WebP EXIF/XMP chunks. Pixel data is untouched.
function stripMetadata(buf, mime) {
  try {
    if (mime === 'image/jpeg') {
      const parts = [buf.subarray(0, 2)]; let i = 2;
      while (i + 4 <= buf.length) {
        if (buf[i] !== 0xff) break;
        const marker = buf[i + 1];
        if (marker === 0xda) { parts.push(buf.subarray(i)); i = buf.length; break; } // SOS: rest is scan data
        const len = buf.readUInt16BE(i + 2);
        if (len < 2 || i + 2 + len > buf.length) break;
        if (!(marker >= 0xe0 && marker <= 0xef) && marker !== 0xfe) parts.push(buf.subarray(i, i + 2 + len));
        i += 2 + len;
      }
      if (i < buf.length && parts.length === 1) return buf; // unparsable: keep original
      return Buffer.concat(parts);
    }
    if (mime === 'image/png') {
      const drop = new Set(['tEXt', 'iTXt', 'zTXt', 'eXIf', 'tIME']);
      const parts = [buf.subarray(0, 8)]; let i = 8;
      while (i + 12 <= buf.length) {
        const len = buf.readUInt32BE(i); const type = buf.toString('ascii', i + 4, i + 8);
        if (i + 12 + len > buf.length) break;
        if (!drop.has(type)) parts.push(buf.subarray(i, i + 12 + len));
        i += 12 + len;
        if (type === 'IEND') break;
      }
      return parts.length > 1 ? Buffer.concat(parts) : buf;
    }
    if (mime === 'image/webp') {
      const parts = []; let i = 12;
      while (i + 8 <= buf.length) {
        const type = buf.toString('ascii', i, i + 4);
        const len = buf.readUInt32LE(i + 4); const total = 8 + len + (len % 2);
        if (i + total > buf.length) break;
        if (type !== 'EXIF' && type !== 'XMP ') parts.push(buf.subarray(i, i + total));
        i += total;
      }
      if (!parts.length) return buf;
      const body = Buffer.concat(parts);
      const head = Buffer.alloc(12);
      head.write('RIFF', 0); head.writeUInt32LE(4 + body.length, 4); head.write('WEBP', 8);
      return Buffer.concat([head, body]);
    }
  } catch (e) { /* fall through to original */ }
  return buf;
}

// Recipient lookup with legacy-Blob fallback. A token missing from the new
// store may be an older letter still in the suspended Blob store: try to
// migrate it on demand (token + letter + photos, hashes preserved). If Blob
// is unreachable we cannot prove the letter does not exist, so callers must
// answer 503 temporarily-unavailable (maintenance popup), never not-found.
async function findLetterByToken(tokenHash) {
  // Revoked/deleted links get a tombstone so they answer 410 immediately
  // instead of falling through to the legacy-Blob lookup (503).
  if (await store.getJSON(`revoked-tokens/${tokenHash}.json`)) return { revoked: true };
  const t = await store.getJSON(`tokens/${tokenHash}.json`);
  if (t) {
    const l = await store.getJSON(letterPath(t.letterId));
    if (l && tokenHashes(l).includes(tokenHash)) return { letter: l };
    return { unavailable: true }; // token without letter = storage inconsistency
  }
  if (!process.env.BLOB_READ_WRITE_TOKEN) return { letter: null };
  let oldToken;
  try {
    const got = await blobMigrate.getBlob(`tokens/${tokenHash}.json`);
    if (!got) return { letter: null }; // healthy Blob lookup: truly no such link
    oldToken = JSON.parse(got.body.toString('utf8'));
    const letterGot = await blobMigrate.getBlob(letterPath(oldToken.letterId));
    if (!letterGot) return { unavailable: true };
    const letter = JSON.parse(letterGot.body.toString('utf8'));
    const paths = [`tokens/${tokenHash}.json`, letterPath(letter.id),
      ...(letter.photos || []).map(p => p.path)];
    await blobMigrate.migratePaths(store, paths);
    return { letter };
  } catch (e) {
    console.error('legacy blob lookup failed', e && e.message);
    return { unavailable: true, legacyError: String(e && e.message || e).slice(0, 300) };
  }
}
const linkRevoked = res => send(res, 410, {
  error: 'This letter link has been revoked by the sender. Ask them to send a new link.',
  code: 'LINK_REVOKED' });
const oldUnavailable = res => send(res, 503, {
  error: 'Under maintenance — this letter is temporarily unavailable while we restore older letters. Your letters are safe.',
  code: 'OLD_LETTER_UNAVAILABLE' });


// ---------- aggregate locations (Vercel geo headers, counts only) ----------
// Country/region/city from x-vercel-ip-* headers are counted in aggregate
// ONLY: the IP address and latitude/longitude headers are never read or
// stored, and counts are never tied to an account, email or letter.
function geoFromHeaders(req) {
  const clean = (v, max) => {
    let t = String(v || '');
    try { t = decodeURIComponent(t); } catch (e) {}
    return t.replace(/[^\p{L}\p{N} .'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, max);
  };
  // Only trust geo headers when the request really came through Vercel edge
  // (x-vercel-id is set by the platform); otherwise stats could be spoofed.
  if (process.env.NODE_ENV === 'production' && !req.headers['x-vercel-id'])
    return { country: 'Unknown', region: 'Unknown', city: 'Unknown' };
  const cc = String(req.headers['x-vercel-ip-country'] || '').toUpperCase();
  return {
    country: /^[A-Z]{2}$/.test(cc) ? cc : 'Unknown',
    region: clean(req.headers['x-vercel-ip-country-region'], 40) || 'Unknown',
    city: clean(req.headers['x-vercel-ip-city'], 60) || 'Unknown',
  };
}
async function recordGeo(kind, req) {
  try {
    const g = geoFromHeaders(req);
    const path = `stats/geo/${kind}.json`;
    const cur = await store.getJSON(path) ||
      { since: Date.now(), total: 0, countries: {}, regions: {}, cities: {} };
    const bump = (obj, key) => {
      const k = (key in obj || Object.keys(obj).length < 200) ? key : 'Other';
      obj[k] = (obj[k] || 0) + 1;
    };
    cur.total = (cur.total || 0) + 1;
    bump(cur.countries, g.country);
    bump(cur.regions, g.region === 'Unknown' ? 'Unknown' : `${g.region}, ${g.country}`);
    bump(cur.cities, g.city === 'Unknown' ? 'Unknown' : `${g.city}, ${g.country}`);
    await store.putJSON(path, cur);
  } catch (e) { console.error('geo aggregate failed', e && e.message); }
}
function topGeo(doc) {
  const top = obj => Object.entries(obj || {}).sort((a, b) => b[1] - a[1])
    .slice(0, 10).map(([name, count]) => ({ name, count }));
  if (!doc) return { since: null, total: 0, countries: [], regions: [], cities: [] };
  return { since: doc.since || null, total: doc.total || 0,
    countries: top(doc.countries), regions: top(doc.regions), cities: top(doc.cities) };
}

module.exports = async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const route = (url.searchParams.get('path') || url.pathname.replace(/^\/api\//, '')).replace(/^\//, '');
  const method = req.method;
  try {
    if (!csrfOk(req)) return send(res, 403, { error: 'Request blocked.', code: 'CSRF' });
    if (route === 'status' || route === 'health')
      return send(res, 200, { ok: true, maintenance: process.env.MAINTENANCE_MODE === '1' });
    if (route === 'boot') { // one round-trip: maintenance + session (perf)
      const u = await currentUser(req);
      return send(res, 200, { ok: true, maintenance: process.env.MAINTENANCE_MODE === '1',
        user: u ? { email: u.email, name: u.name || null, admin: u.email === ADMIN_EMAIL } : null });
    }
    if (process.env.MAINTENANCE_MODE === '1')
      return send(res, 503, { error: 'Under maintenance — back soon. Your letters are safe.', code: 'maintenance' });
    // ---------- auth ----------
    if (route === 'auth/signup' && method === 'POST') {
      const rl = await rateLimit('signup-ip', clientIp(req), 10, 60 * 60e3);
      if (!rl.ok) return tooMany(res, rl, 'Too many sign-ups from this connection. Wait a while and try again.');
      const b = await readBody(req);
      const email = norm(b.email);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email.' });
      if (String(b.password || '').length < 8) return send(res, 400, { error: 'Password needs at least 8 characters.' });
      if (await store.getJSON(userPath(email))) return send(res, 409, { error: 'Account exists. Log in instead.' });
      // Atomic create-if-absent: each signup writes a unique claim record,
      // then the earliest live claim wins. Parallel signups for one email
      // can no longer both succeed with different passwords.
      const claimId = id();
      const claimPrefix = `user-claims/${sha(email)}/`;
      await store.putJSON(`${claimPrefix}${claimId}.json`, { claimId, createdAt: Date.now() });
      const claims = (await Promise.all((await store.list(claimPrefix)).map(p => store.getJSON(p))))
        .filter(c => c && Date.now() - c.createdAt < 10 * 60e3)
        .sort((a, b2) => a.createdAt - b2.createdAt || String(a.claimId).localeCompare(String(b2.claimId)));
      if (!claims.length || claims[0].claimId !== claimId) {
        await store.del(`${claimPrefix}${claimId}.json`);
        return send(res, 409, { error: 'Account exists. Log in instead.' });
      }
      if (await store.getJSON(userPath(email))) { // appeared while claiming
        await store.del(`${claimPrefix}${claimId}.json`);
        return send(res, 409, { error: 'Account exists. Log in instead.' });
      }
      const displayName = String(b.displayName || b.name || '').trim().replace(/\s+/g, ' ').slice(0, 80) || null;
      const now = Date.now();
      const user = { id: id(), email, displayName, passHash: hashSecret(b.password),
        tokenVersion: 0, createdAt: now, lastActiveAt: now };
      await store.putJSON(userPath(email), user);
      await recordGeo('accounts', req); // aggregate only, not tied to this account
      return send(res, 200, { email, name: displayName }, { 'Set-Cookie': sessionCookie(user) });
    }
    if (route === 'auth/login' && method === 'POST') {
      const b = await readBody(req);
      const email = norm(b.email || '');
      const ip = clientIp(req);
      const rlIp = await rateLimit('login-ip', ip, 30, 15 * 60e3);
      if (!rlIp.ok) return tooMany(res, rlIp);
      const rlAcct = await rateLimit('login-acct', `${email}|${ip}`, 10, 15 * 60e3);
      if (!rlAcct.ok) return tooMany(res, rlAcct);
      const user = await store.getJSON(userPath(email));
      if (!user) {
        // Dummy verify so missing-account timing matches wrong-password.
        // OLD_ACCOUNT_OR_WRONG stays until legacy popups retire
        // (LEGACY_POPUPS=0 makes the error fully uniform).
        verifySecret(b.password || '', DUMMY_HASH);
        return send(res, 401, { error: 'Email or password is wrong.', code: process.env.LEGACY_POPUPS === '0' ? undefined : 'OLD_ACCOUNT_OR_WRONG' });
      }
      if (!verifySecret(b.password || '', user.passHash)) return send(res, 401, { error: 'Email or password is wrong.' });
      user.lastActiveAt = Date.now();
      await store.putJSON(userPath(user.email), user);
      return send(res, 200, { email: user.email, name: user.displayName || null }, { 'Set-Cookie': sessionCookie(user) });
    }
    if (route === 'auth/logout' && method === 'POST') {
      const u = await currentUser(req);
      if (u) { // revoke every session for this account, incl. copied cookies
        u.record.tokenVersion = (u.record.tokenVersion || 0) + 1;
        await store.putJSON(userPath(u.email), u.record);
      }
      return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
    }
    if (route === 'auth/me') {
      const u = await currentUser(req);
      return send(res, 200, { user: u ? { email: u.email, name: u.name || null, admin: u.email === ADMIN_EMAIL } : null });
    }
    if (route === 'auth/change-password' && method === 'POST') {
      const u = await currentUser(req); if (!u) return send(res, 401, { error: 'Log in first.' });
      const rl = await rateLimit('change-pw', u.uid, 10, 60 * 60e3);
      if (!rl.ok) return tooMany(res, rl);
      const b = await readBody(req);
      if (!verifySecret(b.currentPassword || '', u.record.passHash))
        return send(res, 403, { error: 'Current password is wrong.' });
      if (String(b.newPassword || '').length < 8) return send(res, 400, { error: 'Password needs at least 8 characters.' });
      u.record.passHash = hashSecret(b.newPassword);
      u.record.tokenVersion = (u.record.tokenVersion || 0) + 1; // revoke other sessions
      await store.putJSON(userPath(u.email), u.record);
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(u.record) });
    }
    if (route === 'auth/forgot-password' && method === 'POST') {
      const rl = await rateLimit('forgot-ip', clientIp(req), 5, 60 * 60e3);
      if (!rl.ok) return tooMany(res, rl);
      const b = await readBody(req);
      const email = norm(b.email || '');
      // Uniform response whether or not the account exists (no enumeration).
      const reply = () => send(res, 200, { ok: true,
        message: 'If an account exists for that email, a password reset link is on its way.' });
      const user = await store.getJSON(userPath(email));
      if (!user) { verifySecret('x', DUMMY_HASH); return reply(); }
      const rlAcct = await rateLimit('forgot-acct', email, 3, 60 * 60e3);
      if (!rlAcct.ok) return reply();
      const token = crypto.randomBytes(32).toString('base64url');
      await store.putJSON(`password-resets/${sha(token)}.json`,
        { email, expiresAt: Date.now() + 60 * 60e3, createdAt: Date.now() });
      const sent = await sendResetEmail(email, token);
      if (!sent) console.error('password reset email not sent: no email provider configured');
      return reply();
    }
    if (route === 'auth/reset-password' && method === 'POST') {
      const rl = await rateLimit('reset-ip', clientIp(req), 10, 60 * 60e3);
      if (!rl.ok) return tooMany(res, rl);
      const b = await readBody(req);
      if (String(b.newPassword || '').length < 8) return send(res, 400, { error: 'Password needs at least 8 characters.' });
      const path = `password-resets/${sha(String(b.token || ''))}.json`;
      const rec = await store.getJSON(path);
      if (!rec || rec.expiresAt < Date.now())
        return send(res, 400, { error: 'This reset link is invalid or has expired. Request a new one.' });
      const user = await store.getJSON(userPath(rec.email));
      await store.del(path); // single use, even if the account is gone
      if (!user) return send(res, 400, { error: 'This reset link is invalid or has expired. Request a new one.' });
      user.passHash = hashSecret(b.newPassword);
      user.tokenVersion = (user.tokenVersion || 0) + 1; // revoke all sessions
      await store.putJSON(userPath(user.email), user);
      return send(res, 200, { ok: true }, { 'Set-Cookie': sessionCookie(user) });
    }
    if (route === 'auth/delete-account' && method === 'POST') {
      const u = await currentUser(req); if (!u) return send(res, 401, { error: 'Log in first.' });
      const b = await readBody(req);
      if (b.confirm !== 'DELETE') return send(res, 400, { error: 'Type DELETE to confirm.' });
      // Scan every letter by ownerId, not just the owner index: relying on
      // the index left pre-index letters orphaned when accounts were deleted.
      const letters = (await Promise.all((await store.list('letters/'))
        .map(p => store.getJSON(p)))).filter(l => l && l.ownerId === u.uid);
      for (const l of letters) await deleteLetter(l); // cascades replies/reports
      for (const p of await store.list('business-campaigns/')) {
        const c = await store.getJSON(p);
        if (c && c.ownerId === u.uid) await store.del(p);
      }
      for (const p of await store.list(`business-usage/${u.uid}/`)) await store.del(p);
      for (const p of await store.list(`business-usage-res/${u.uid}/`)) await store.del(p);
      for (const p of await store.list(`letter-owners/${u.uid}/`)) await store.del(p);
      for (const p of await store.list(`user-claims/${sha(u.email)}/`)) await store.del(p);
      await store.del(userPath(u.email)); // sessions die with the record
      return send(res, 200, { ok: true }, { 'Set-Cookie': clearCookie() });
    }

    // ---------- creator letters ----------
    if (route === 'letters' && method === 'GET') {
      const u = await currentUser(req); if (!u) return send(res, 401, { error: 'Log in first.' });
      const mine = (await ownLetters(u)).map(publicLetter);
      mine.sort((a, b) => b.updatedAt - a.updatedAt);
      return send(res, 200, { letters: mine });
    }
    if (route === 'letters' && method === 'POST') {
      const u = await currentUser(req); if (!u) return send(res, 401, { error: 'Log in to save or publish.' });
      const rl = await rateLimit('letter-create', u.uid, 60, 60 * 60e3);
      if (!rl.ok) return tooMany(res, rl, 'You are creating letters very fast. Wait a while and try again.');
      if ((await ownLetters(u)).length >= MAX_LETTERS_PER_USER)
        return send(res, 400, { error: `You have reached the limit of ${MAX_LETTERS_PER_USER} letters. Delete some old letters to write more.`, code: 'LETTER_LIMIT' });
      const b = await readBody(req);
      const letter = sanitize({
        id: id(), ownerId: u.uid, status: 'draft', photos: [], tokenHash: null, rev: 0,
        attempts: { count: 0, lockedUntil: 0 }, openedAt: null, createdAt: Date.now(), updatedAt: Date.now(),
      }, b);
      await store.putJSON(letterPath(letter.id), letter);
      await store.putJSON(`letter-owners/${u.uid}/${letter.id}.json`, { letterId: letter.id });
      return send(res, 200, { letter: publicLetter(letter) });
    }
    const lm = /^letters\/([\w-]+)$/.exec(route);
    if (lm && method === 'PUT') {
      const ctx = await ownLetter(req, res, lm[1]); if (!ctx) return;
      const b = await readBody(req);
      // Stale-write guard: an autosave/editor holding an older revision must
      // never overwrite a newer correction (the republish bug). Clients that
      // send baseRev get a 409 + the current letter instead of reverting it.
      if (b.baseRev !== undefined && Number(b.baseRev) !== (ctx.letter.rev || 0))
        return send(res, 409, { error: 'This letter was updated since you opened it. We refreshed it — check the latest version, then save again.',
          code: 'STALE_LETTER', letter: publicLetter(ctx.letter) });
      const letter = sanitize(ctx.letter, b);
      delete letter.pinHash; // name-only unlock: legacy PINs no longer apply
      // reorder / captions / notes for existing photos only
      if (Array.isArray(b.photos)) {
        const byId = Object.fromEntries(letter.photos.map(p => [p.id, p]));
        letter.photos = b.photos.filter(p => byId[p.id]).slice(0, 5).map((p, i) =>
          ({ ...byId[p.id], caption: String(p.caption || '').slice(0, 120), note: String(p.note || '').slice(0, 600), order: i }));
      }
      letter.rev = (letter.rev || 0) + 1;
      letter.updatedAt = Date.now();
      await store.putJSON(letterPath(letter.id), letter);
      return send(res, 200, { letter: publicLetter(letter) });
    }
    if (lm && method === 'DELETE') {
      const ctx = await ownLetter(req, res, lm[1]); if (!ctx) return;
      await deleteLetter(ctx.letter);
      return send(res, 200, { ok: true });
    }
    const pm = /^letters\/([\w-]+)\/publish$/.exec(route);
    if (pm && method === 'POST') {
      const ctx = await ownLetter(req, res, pm[1]); if (!ctx) return;
      const l = ctx.letter;
      // Atomic edit+republish: the client may send the current editor fields
      // with the publish request, so the correction and the (re)publish land
      // in one server write — the same already-shared links then serve the
      // corrected content, photos and style. A stale editor (old baseRev)
      // is refused instead of reverting a newer correction.
      const b = await readBody(req).catch(() => ({}));
      const hasFields = b && ['recipient','nicknames','greeting','body','signature','openingStyle','replyEnabled','senderName','photos']
        .some(k => b[k] !== undefined);
      if (hasFields) {
        if (b.baseRev !== undefined && Number(b.baseRev) !== (l.rev || 0))
          return send(res, 409, { error: 'This letter was updated since you opened it. We refreshed it — check the latest version, then publish again.',
            code: 'STALE_LETTER', letter: publicLetter(l) });
        sanitize(l, b);
        delete l.pinHash;
        if (Array.isArray(b.photos)) {
          const byId = Object.fromEntries(l.photos.map(p => [p.id, p]));
          l.photos = b.photos.filter(p => byId[p.id]).slice(0, 5).map((p, i) =>
            ({ ...byId[p.id], caption: String(p.caption || '').slice(0, 120), note: String(p.note || '').slice(0, 600), order: i }));
        }
        l.rev = (l.rev || 0) + 1;
      }
      if (!norm(l.recipient) || !String(l.body || '').trim()) return send(res, 400, { error: 'Add the recipient name and letter first.' });
      const token = crypto.randomBytes(32).toString('base64url'); // 256-bit, unguessable
      // IMPORTANT: publishing a fresh link must NOT kill links already shared.
      // Keep every issued token valid until the letter/account is deleted.
      // Cap live links per letter (oldest beyond 5 stop working).
      const keep = [...tokenHashes(l), sha(token)].slice(-5);
      for (const h of tokenHashes(l)) if (!keep.includes(h)) {
        await store.del(`tokens/${h}.json`);
        await store.putJSON(`revoked-tokens/${h}.json`, { revokedAt: Date.now() });
      }
      l.tokenHashes = keep;
      if (b.expiresInDays !== undefined) {
        const d = Number(b.expiresInDays);
        l.linkExpiresAt = d > 0 ? Date.now() + Math.min(d, 365) * 864e5 : null;
      }
      l.tokenHash = sha(token); l.status = l.openedAt ? 'opened' : 'ready'; l.updatedAt = Date.now();
      l.attempts = { count: 0, lockedUntil: 0 };
      await store.putJSON(`tokens/${l.tokenHash}.json`, { letterId: l.id });
      await store.putJSON(letterPath(l.id), l);
      return send(res, 200, { token, letter: publicLetter(l) });
    }
    const rv = /^letters\/([\w-]+)\/revoke-link$/.exec(route);
    if (rv && method === 'POST') {
      const ctx = await ownLetter(req, res, rv[1]); if (!ctx) return;
      const l = ctx.letter;
      for (const h of tokenHashes(l)) {
        await store.del(`tokens/${h}.json`);
        await store.putJSON(`revoked-tokens/${h}.json`, { revokedAt: Date.now() });
      }
      l.tokenHash = null; l.tokenHashes = []; l.linkExpiresAt = null;
      if (l.status !== 'opened') l.status = 'draft';
      l.updatedAt = Date.now();
      await store.putJSON(letterPath(l.id), l);
      return send(res, 200, { ok: true, letter: publicLetter(l) });
    }
    const ex = /^letters\/([\w-]+)\/link-expiry$/.exec(route);
    if (ex && method === 'POST') {
      const ctx = await ownLetter(req, res, ex[1]); if (!ctx) return;
      const b = await readBody(req);
      const d = Number(b.expiresInDays);
      ctx.letter.linkExpiresAt = d > 0 ? Date.now() + Math.min(d, 365) * 864e5 : null;
      ctx.letter.updatedAt = Date.now();
      await store.putJSON(letterPath(ctx.letter.id), ctx.letter);
      return send(res, 200, { ok: true, letter: publicLetter(ctx.letter) });
    }
    const up = /^letters\/([\w-]+)\/photos$/.exec(route);
    if (up && method === 'POST') {
      const ctx = await ownLetter(req, res, up[1]); if (!ctx) return;
      const l = ctx.letter;
      if (l.photos.length >= 5) return send(res, 400, { error: 'Five photos maximum.' });
      const b = await readBody(req);
      const buf = Buffer.from(String(b.data || '').split(',').pop(), 'base64');
      if (!buf.length || buf.length > MAX_PHOTO) return send(res, 400, { error: 'That photo is still too large after compression. Try a smaller photo or a screenshot of it.', code: 'PHOTO_TOO_LARGE' });
      const mime = sniff(buf);
      if (mime === 'image/heic') return send(res, 400, { error: 'This iPhone HEIC photo could not be converted in your browser. Try again, or share/export it as JPG first.', code: 'HEIC_NOT_CONVERTED' });
      if (!mime || !TYPES[mime]) return send(res, 400, { error: 'That file is not a JPG, PNG, WebP, GIF or HEIC photo.', code: 'PHOTO_TYPE' });
      const clean = stripMetadata(buf, mime); // EXIF/GPS never stored
      const mine = await ownLetters(ctx.u);
      const usedBytes = mine.reduce((n, x) => n + (x.photos || []).reduce((m, p) => m + (p.size || 0), 0), 0);
      if (usedBytes + clean.length > MAX_PHOTO_BYTES_PER_USER)
        return send(res, 400, { error: 'You have reached your photo storage limit. Delete some old letters or photos.', code: 'PHOTO_STORAGE_LIMIT' });
      const pid = id();
      const pathname = `photos/${l.id}/${pid}.${TYPES[mime]}`;
      await store.put(pathname, clean, mime);
      l.photos.push({ id: pid, path: pathname, mime, size: clean.length, caption: String(b.caption || '').slice(0, 120), note: String(b.note || '').slice(0, 600), order: l.photos.length });
      l.rev = (l.rev || 0) + 1;
      l.updatedAt = Date.now();
      await store.putJSON(letterPath(l.id), l);
      return send(res, 200, { letter: publicLetter(l) });
    }
    const pd = /^letters\/([\w-]+)\/photos\/([\w-]+)$/.exec(route);
    if (pd && method === 'DELETE') {
      const ctx = await ownLetter(req, res, pd[1]); if (!ctx) return;
      const l = ctx.letter; const photo = l.photos.find(p => p.id === pd[2]);
      if (photo) await store.del(photo.path);
      l.photos = l.photos.filter(p => p.id !== pd[2]);
      l.rev = (l.rev || 0) + 1; l.updatedAt = Date.now();
      await store.putJSON(letterPath(l.id), l);
      return send(res, 200, { letter: publicLetter(l) });
    }
    if (route === 'photo-owner') { // owner preview of own photo
      const ctx = await ownLetter(req, res, url.searchParams.get('letter') || ''); if (!ctx) return;
      const photo = ctx.letter.photos.find(p => p.id === url.searchParams.get('photo'));
      if (!photo) return send(res, 404, { error: 'Not found.' });
      const buf = await store.get(photo.path);
      res.writeHead(200, { 'Content-Type': photo.mime, 'Cache-Control': 'private, no-store' });
      return res.end(buf);
    }

    // ---------- AI draft ----------
    if (route === 'ai/draft' && method === 'POST') {
      const b = await readBody(req);
      const relationships = ['work mate', 'school friend', 'colleague', 'mentor', 'lover'];
      const relationship = String(b.relationship || '').trim().toLowerCase();
      const name = String(b.name || '').trim().slice(0, 80);
      if (!name) return send(res, 400, { error: 'Add their name first.' });
      if (!relationships.includes(relationship))
        return send(res, 400, { error: 'Choose a relationship: work mate, school friend, colleague, mentor or lover.' });
      const tone = ['warm','grateful','playful','romantic','professional','heartfelt'].includes(String(b.tone||'').toLowerCase())
        ? String(b.tone).toLowerCase() : 'warm';
      const memories = String(b.memories || '').slice(0, 800);
      const senderName = String(b.senderName || '').trim().slice(0, 80);
      // Rate limit: signed-in 30/day, visitor 8/day per hashed IP (no raw IP stored).
      const u = await currentUser(req);
      const ip = clientIp(req); // platform IP only; client XFF is not trusted
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
      const rlPath = `stats/ai/${day}-${sha(u ? 'user:' + u.uid : 'ip:' + ip).slice(0, 24)}.json`;
      const rlHour = await rateLimit('ai-hour', u ? 'user:' + u.uid : 'ip:' + ip, u ? 30 : 15, 60 * 60e3);
      if (!rlHour.ok) return tooMany(res, rlHour, 'AI drafting limit reached for now. You can still write or edit the letter yourself.');
      const rl = await store.getJSON(rlPath);
      const limit = u ? 30 : 8;
      if ((rl && rl.count || 0) >= limit)
        return send(res, 429, { error: 'AI drafting limit reached for today. You can still write or edit the letter yourself.', code: 'AI_RATE_LIMIT' });
      await store.putJSON(rlPath, { day, count: (rl && rl.count || 0) + 1 });
      const fallback = () => {
        const relLine = {
          'work mate': 'Working alongside you this year made even the hard days lighter.',
          'school friend': 'School would not have felt the same without you in it.',
          'colleague': 'I have learned a lot from the way you show up and do your work.',
          'mentor': 'Thank you for the guidance, patience and belief you poured into me this year.',
          'lover': 'Loving you has been one of the best parts of my year.',
        }[relationship];
        return { source: 'template', greeting: `Dear ${name},`,
          body: `As this year comes to a close, I wanted you to hear this from me directly. ${relLine}${memories ? ` I still think about ${memories.replace(/\.+$/,'')}.` : ''} Thank you for being part of my year. I am carrying the good memories with me, and I hope the new year is kind to you in every way you deserve.`,
          signature: senderName ? `With gratitude, ${senderName}` : 'With gratitude,' };
      };
      const key = process.env.GEMINI_API_KEY;
      if (!key) return send(res, 200, { ...fallback(), notice: 'AI is not connected yet, so we made a starter draft you can edit.' });
      try {
        const model = process.env.GEMINI_MODEL || 'gemini-3.5-flash-lite';
        const prompt = `Write an end-of-year letter draft. Recipient name: ${name}. Relationship to sender: ${relationship}. Tone: ${tone}. Sender name: ${senderName || '(not given)'}. Memories/details supplied by sender: ${memories || '(none)'}. Rules: use ONLY the supplied details, invent no facts, events, statistics or promises. 120-190 words body. Warm, specific, natural, not corporate. Return ONLY valid JSON with keys greeting, body, signature.`;
        const ctrl = new AbortController(); const timer = setTimeout(() => ctrl.abort(), 20000);
        const base = (process.env.GEMINI_API_BASE || 'https://generativelanguage.googleapis.com').replace(/\/$/,'');
        const r = await fetch(`${base}/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST', signal: ctrl.signal,
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
          body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { temperature: 0.8, maxOutputTokens: 700, responseMimeType: 'application/json' } }),
        }).finally(() => clearTimeout(timer));
        if (!r.ok) throw new Error('gemini-' + r.status);
        const data = await r.json();
        const text = data?.candidates?.[0]?.content?.parts?.map(x => x.text || '').join('') || '';
        const parsed = JSON.parse(text.replace(/^```(?:json)?|```$/g, '').trim());
        if (!parsed.greeting || !parsed.body) throw new Error('gemini-shape');
        return send(res, 200, { source: 'ai',
          greeting: String(parsed.greeting).slice(0, 200),
          body: String(parsed.body).slice(0, 4000),
          signature: String(parsed.signature || (senderName ? `With gratitude, ${senderName}` : 'With gratitude,')).slice(0, 120) });
      } catch (e) {
        return send(res, 200, { ...fallback(), notice: 'AI was unavailable just now, so we made a starter draft you can edit.' });
      }
    }

    // ---------- recipient ----------
    const rm = /^open\/([\w-]+)$/.exec(route);
    if (rm && method === 'GET') { // sealed envelope only, no content
      const found = await findLetterByToken(sha(rm[1]));
      if (found.revoked) return linkRevoked(res);
      if (found.unavailable) return oldUnavailable(res);
      const l = found.letter;
      if (!l) return send(res, 404, { error: 'This letter link was not found. It may be incomplete, or the letter may have been deleted. Ask the sender to copy and resend the full link.', code: 'LETTER_NOT_FOUND' });
      if (l.linkExpiresAt && l.linkExpiresAt < Date.now())
        return send(res, 410, { error: 'This letter link has expired. Ask the sender to send a new link.', code: 'LINK_EXPIRED' });
      return send(res, 200, { sealed: true, openingStyle: l.openingStyle||'wax', replyEnabled: l.replyEnabled!==false, business: l.business||null });
    }
    if (rm && method === 'POST') {
      const found = await findLetterByToken(sha(rm[1]));
      if (found.revoked) return linkRevoked(res);
      if (found.unavailable) return oldUnavailable(res);
      const l = found.letter;
      if (!l) return send(res, 404, { error: 'This letter link was not found. It may be incomplete, or the letter may have been deleted. Ask the sender to copy and resend the full link.', code: 'LETTER_NOT_FOUND' });
      if (l.linkExpiresAt && l.linkExpiresAt < Date.now())
        return send(res, 410, { error: 'This letter link has expired. Ask the sender to send a new link.', code: 'LINK_EXPIRED' });
      // Lockout is per IP + letter, so one attacker can't lock out the
      // real recipient on another connection.
      const attPath = `attempts/${l.id}/${sha(clientIp(req)).slice(0, 32)}.json`;
      const att = await store.getJSON(attPath) || { count: 0, lockedUntil: 0 };
      if (att.lockedUntil > Date.now())
        return send(res, 429, { error: 'Too many tries. Wait a few minutes and try again.' },
          { 'Retry-After': String(Math.ceil((att.lockedUntil - Date.now()) / 1000)) });
      const b = await readBody(req);
      const names = [l.recipient, ...(l.nicknames || [])].map(norm);
      const nameOk = names.includes(norm(b.name));
      // Re-read before writing attempts/openedAt so this whole-record write
      // can never revert a correction the sender just saved/republished.
      const fresh = await store.getJSON(letterPath(l.id)) || l;
      fresh.attempts = fresh.attempts || { count: 0, lockedUntil: 0 };
      if (!nameOk) {
        att.count = (att.count || 0) + 1;
        if (att.count >= 5) { att.lockedUntil = Date.now() + 15 * 60e3; att.count = 0; }
        await store.putJSON(attPath, att);
        return send(res, 403, { error: 'That name does not match this letter. Try again.' });
      }
      await store.del(attPath);
      fresh.attempts = { count: 0, lockedUntil: 0 };
      if (!fresh.openedAt) { fresh.openedAt = Date.now(); fresh.status = 'opened'; }
      await store.putJSON(letterPath(fresh.id), fresh);
      Object.assign(l, fresh); // serve the newest content/style/photos
      const exp = Date.now() + 60 * 60e3; // signed photo links expire in 1 hour
      return send(res, 200, {
        recipient: l.recipient, greeting: l.greeting, body: l.body, signature: l.signature, openingStyle: l.openingStyle||'wax', replyEnabled: l.replyEnabled!==false, business: l.business||null, senderName: l.senderName||null,
        photos: [...l.photos].sort((a, b) => a.order - b.order).map(p => ({
          caption: p.caption, note: p.note,
          url: `/api/photo?letter=${l.id}&photo=${p.id}&exp=${exp}&sig=${photoSig(l.id, p.id, exp)}`,
        })),
      });
    }
    if (route === 'photo') { // signed, expiring recipient photo link
      const lid = url.searchParams.get('letter'), pid = url.searchParams.get('photo');
      const exp = Number(url.searchParams.get('exp') || 0);
      if (exp < Date.now() || url.searchParams.get('sig') !== photoSig(lid, pid, exp))
        return send(res, 403, { error: 'This photo link has expired.' });
      const l = await store.getJSON(letterPath(lid || ''));
      const photo = l && l.photos.find(p => p.id === pid);
      if (!photo) return send(res, 404, { error: 'Not found.' });
      const buf = await store.get(photo.path);
      res.writeHead(200, { 'Content-Type': photo.mime, 'Cache-Control': 'private, no-store' });
      return res.end(buf);
    }
    const rep = /^open\/([\w-]+)\/report$/.exec(route);
    if (rep && method === 'POST') {
      const found = await findLetterByToken(sha(rep[1]));
      if (found.revoked) return linkRevoked(res);
      if (found.unavailable) return oldUnavailable(res);
      if (!found.letter) return send(res, 404, { error: 'This letter link was not found.', code: 'LETTER_NOT_FOUND' });
      const rlRep = await rateLimit('report-ip', clientIp(req), 10, 60 * 60e3);
      if (!rlRep.ok) return tooMany(res, rlRep);
      const rlRepL = await rateLimit('report-letter', found.letter.id, MAX_REPORTS_PER_LETTER, 24 * 60 * 60e3);
      if (!rlRepL.ok) return tooMany(res, rlRepL);
      if ((await store.list('reports/')).length > 10000) return send(res, 429, { error: 'Reports are temporarily unavailable.', code: 'RATE_LIMIT' });
      const t = { letterId: found.letter.id };
      const b = await readBody(req);
      const rid = id();
      await store.putJSON(`reports/${rid}.json`, {
        id: rid, letterId: t.letterId, reason: String(b.reason || 'Reported by recipient').slice(0, 1000), createdAt: Date.now(),
      });
      return send(res, 200, { ok: true });
    }

    // ---------- reply inbox / notifications ----------
    const replyPost = /^open\/([\w-]+)\/reply$/.exec(route);
    if (replyPost && method === 'POST') {
      const found = await findLetterByToken(sha(replyPost[1]));
      if (found.revoked) return linkRevoked(res);
      if (found.unavailable) return oldUnavailable(res);
      const l = found.letter;
      if (!l) return send(res, 404, { error: 'This letter link was not found.', code: 'LETTER_NOT_FOUND' });
      if (l.replyEnabled === false) return send(res, 403, { error: 'Replies are closed for this letter.' });
      if (l.linkExpiresAt && l.linkExpiresAt < Date.now())
        return send(res, 410, { error: 'This letter link has expired.', code: 'LINK_EXPIRED' });
      const rlReply = await rateLimit('reply-ip', clientIp(req), 20, 60 * 60e3);
      if (!rlReply.ok) return tooMany(res, rlReply);
      if ((await store.list(`replies/${l.id}/`)).length >= MAX_REPLIES_PER_LETTER)
        return send(res, 400, { error: 'This letter has received the maximum number of replies.' });
      const b = await readBody(req);
      const names=[l.recipient,...(l.nicknames||[])].map(norm);
      if (!names.includes(norm(b.name)))
        return send(res, 403, { error: 'That name does not match this letter.' });
      if (!String(b.body||'').trim()) return send(res,400,{error:'Write your reply first.'});
      const rid=id();
      const reply={id:rid,letterId:l.id,ownerId:l.ownerId,fromName:String(b.name).slice(0,80),
        greeting:String(b.greeting||'').slice(0,200),body:String(b.body).slice(0,20000),
        signature:String(b.signature||'').slice(0,120),createdAt:Date.now(),readAt:null};
      await store.putJSON(`replies/${l.id}/${rid}.json`, reply);
      return send(res,200,{ok:true,reply:{id:rid,createdAt:reply.createdAt}});
    }
    if (route==='inbox' && method==='GET') {
      const u=await currentUser(req); if(!u) return send(res,401,{error:'Log in first.'});
      const letters=await ownLetters(u);
      const threads=await Promise.all(letters.map(async l=>{
        const replies=(await Promise.all((await store.list(`replies/${l.id}/`)).map(p=>store.getJSON(p))))
          .filter(Boolean).sort((a,b)=>a.createdAt-b.createdAt);
        return {letter:publicLetter(l),replies};
      }));
      threads.sort((a,b)=>Math.max(b.letter.updatedAt,...b.replies.map(r=>r.createdAt),0)-Math.max(a.letter.updatedAt,...a.replies.map(r=>r.createdAt),0));
      const notifications=[];
      for(const t of threads){
        if(t.letter.openedAt) notifications.push({type:'opened',at:t.letter.openedAt,letterId:t.letter.id,text:`${t.letter.recipient} opened your letter`});
        for(const r of t.replies) notifications.push({type:'reply',at:r.createdAt,letterId:t.letter.id,text:`${r.fromName} replied to your letter`});
      }
      notifications.sort((a,b)=>b.at-a.at);
      return send(res,200,{threads,notifications});
    }
    // ---------- business templates (template once, small customer rows) ----------
    const TEMPLATES=[
      {id:'thank-you',name:'Thank you customer',greeting:'Dear {{first_name}},',body:'Thank you for choosing {{business}}. Your support means the world to us, and we do not take it for granted.',signature:'With gratitude, {{business}}'},
      {id:'year-end',name:'End-of-year appreciation',greeting:'Dear {{first_name}},',body:'As the year closes, thank you for being part of our story at {{business}}. We look forward to serving you even better next year.',signature:'Warm wishes, {{business}}'},
      {id:'loyalty',name:'Loyalty',greeting:'Dear {{first_name}},',body:'You have stood with {{business}}, and we notice. Thank you for your loyalty — this letter is our small way of saying it.',signature:'Thank you, {{business}}'},
      {id:'welcome',name:'New customer welcome',greeting:'Welcome, {{first_name}},',body:'Welcome to {{business}}. We are glad you are here and we will do our best to make every visit worth it.',signature:'Welcome aboard, {{business}}'},
      {id:'make-good',name:'Apology / make-good',greeting:'Dear {{first_name}},',body:'We are sorry we fell short. Thank you for giving {{business}} the chance to make it right.',signature:'Sincerely, {{business}}'},
      {id:'birthday',name:'Birthday treat',greeting:'Happy birthday, {{first_name}}!',body:'Everyone at {{business}} wishes you a wonderful year ahead. Thank you for celebrating with us.',signature:'With best wishes, {{business}}'}];
    const monthKey=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Lagos',year:'numeric',month:'2-digit'}).format(new Date());
    const resetsAt=()=>{const d=new Date();return new Date(Date.UTC(d.getUTCFullYear(),d.getUTCMonth()+1,1)).toISOString();};
    // Atomic quota via reservation records: each send first writes a unique
    // reservation, then ranks itself against every reservation + the legacy
    // counter. Accepted sends keep their reservation, so later sends always
    // count them — parallel batches cannot exceed the limit. Losers delete
    // their reservation and get 402 (whole batch rejected, no partial send).
    async function quota(u){const m=monthKey();
      const [rec,resPaths]=await Promise.all([store.getJSON(`business-usage/${u.uid}/${m}.json`),
        store.list(`business-usage-res/${u.uid}/${m}/`)]);
      const reservations=(await Promise.all(resPaths.map(p=>store.getJSON(p)))).filter(Boolean);
      const used=(rec?.count||0)+reservations.reduce((n,r)=>n+(r.count||0),0);
      return{used,limit:10,remaining:Math.max(0,10-used),resetsAt:resetsAt(),month:m};}
    async function reserveQuota(u,n){
      const m=monthKey(); const rid=id();
      const path=`business-usage-res/${u.uid}/${m}/${rid}.json`;
      await store.putJSON(path,{id:rid,count:n,createdAt:Date.now()});
      const [rec,resPaths]=await Promise.all([store.getJSON(`business-usage/${u.uid}/${m}.json`),
        store.list(`business-usage-res/${u.uid}/${m}/`)]);
      const reservations=(await Promise.all(resPaths.map(p=>store.getJSON(p)))).filter(Boolean)
        .sort((a,b)=>a.createdAt-b.createdAt||String(a.id).localeCompare(String(b.id)));
      let before=rec?.count||0;
      for(const r of reservations){ if(r.id===rid) break; before+=r.count||0; }
      if(before+n>10){ await store.del(path); return null; }
      return path;
    }
    if(route==='business/templates') return send(res,200,{templates:TEMPLATES});
    if(route==='business/dashboard'&&method==='GET'){
      const u=await currentUser(req); if(!u) return send(res,401,{error:'Log in first.'});
      const [q,campaigns,letters]=await Promise.all([quota(u),
        Promise.all((await store.list('business-campaigns/')).map(p=>store.getJSON(p))),
        ownLetters(u)]);
      const mine=campaigns.filter(c=>c&&c.ownerId===u.uid).sort((a,b)=>b.createdAt-a.createdAt);
      const bl=letters.filter(l=>l&&l.business);
      let replied=0; await Promise.all(bl.map(async l=>{replied+=(await store.list(`replies/${l.id}/`)).length;}));
      return send(res,200,{quota:q,campaigns:mine,stats:{sent:bl.length,opened:bl.filter(l=>l.openedAt).length,replied}});
    }
    if(route==='business/send'&&method==='POST'){
      const u=await currentUser(req); if(!u) return send(res,401,{error:'Log in first.'});
      const b=await readBody(req);
      const tpl=TEMPLATES.find(t=>t.id===b.templateId)||TEMPLATES[0];
      const businessName=String(b.businessName||'').trim().slice(0,80);
      if(!businessName) return send(res,400,{error:'Add your business name.'});
      let customers=Array.isArray(b.customers)?b.customers:[];
      if(typeof b.customersText==='string') customers=b.customersText.split(/\n|;/).map(x=>{const[name,email]=x.split(',').map(s=>(s||'').trim());return{name,email};});
      customers=customers.map(c=>({name:String(c.name||'').trim().slice(0,80),email:String(c.email||'').trim().slice(0,120)}))
        .filter(c=>c.name).filter((c,i,a)=>a.findIndex(x=>norm(x.name)===norm(c.name)&&(x.email||'')===(c.email||''))===i).slice(0,100);
      if(!customers.length) return send(res,400,{error:'Add at least one customer.'});
      const q=await quota(u);
      if(customers.length>q.remaining) return send(res,402,{error:`Only ${q.remaining} free sends left this month (${q.used}/10 used). Pick ${q.remaining} customer${q.remaining===1?'':'s'} or upgrade.`,code:'BUSINESS_QUOTA',quota:q});
      const reservation=await reserveQuota(u,customers.length);
      if(!reservation){ const q2=await quota(u);
        return send(res,402,{error:`Only ${q2.remaining} free sends left this month (${q2.used}/10 used).`,code:'BUSINESS_QUOTA',quota:q2}); }
      const brandColor=/^#[0-9a-f]{6}$/i.test(b.brandColor||'')?b.brandColor:'#6d1220';
      const offer=String(b.offer||'').slice(0,200);
      const template={id:tpl.id,name:tpl.name,greeting:String(b.greeting||tpl.greeting).slice(0,200),
        body:String(b.body||tpl.body).slice(0,5000),signature:String(b.signature||tpl.signature).slice(0,120)};
      const cid=id(); const campaign={id:cid,ownerId:u.uid,businessName,brandColor,offer,template,
        customerCount:customers.length,createdAt:Date.now()};
      try{
        await store.putJSON(`business-campaigns/${cid}.json`,campaign);
        const merge=(txt,c)=>txt.replaceAll('{{first_name}}',c.name.split(' ')[0]).replaceAll('{{business}}',businessName).replaceAll('{{offer}}',offer);
        const sent=[];
        for(const c of customers){
          const token=crypto.randomBytes(32).toString('base64url');
          const letter={id:id(),ownerId:u.uid,status:'ready',photos:[],recipient:c.name,nicknames:[],
            greeting:merge(template.greeting,c),body:merge(template.body,c)+(offer?`\n\n${offer}`:''),
            signature:merge(template.signature,c),openingStyle:['wax','trifold','scroll','modern'].includes(b.openingStyle)?b.openingStyle:'wax',
            replyEnabled:true,senderName:businessName,business:{campaignId:cid,name:businessName,brandColor,templateId:tpl.id},
            tokenHash:sha(token),tokenHashes:[sha(token)],attempts:{count:0,lockedUntil:0},
            openedAt:null,createdAt:Date.now(),updatedAt:Date.now()};
          await store.putJSON(`tokens/${letter.tokenHash}.json`,{letterId:letter.id});
          await store.putJSON(letterPath(letter.id),letter);
          await store.putJSON(`letter-owners/${u.uid}/${letter.id}.json`,{letterId:letter.id});
          sent.push({name:c.name,email:c.email||null,letterId:letter.id,token});
        }
        return send(res,200,{campaign,quota:await quota(u),sent});
      }catch(e){ await store.del(reservation); throw e; }
    }
    // ---------- analytics counter (aggregate only, no personal data) ----------
    if (route === 'visit' && method === 'POST') {
      // Counts one visit per browser session (client dedupes). Stores only a
      // per-day total — no IP, user-agent, email or identifier is saved.
      const ua = String(req.headers['user-agent'] || '');
      if (/bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return send(res, 200, { ok: true, counted: false });
      const rlVisit = await rateLimit('visit-ip', clientIp(req), 120, 60 * 60e3);
      if (!rlVisit.ok) return send(res, 200, { ok: true, counted: false });
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
      const p = `stats/visits/${day}.json`;
      const cur = await store.getJSON(p);
      await store.putJSON(p, { day, count: (cur && cur.count || 0) + 1 });
      await recordGeo('visitors', req);
      return send(res, 200, { ok: true, counted: true });
    }
    if (route === 'admin/migrate-blob' && method === 'POST') {
      // Legacy Blob -> Supabase migration. Admin session, or one-time
      // MIGRATION_SECRET header (set in Vercel env, removed after use).
      // Blob token never leaves the server; response is counts only.
      const u = await currentUser(req);
      const given = String(req.headers['x-migration-secret'] || '');
      const expected = process.env.MIGRATION_SECRET || '';
      const secretOk = expected && given.length === expected.length &&
        crypto.timingSafeEqual(Buffer.from(given), Buffer.from(expected));
      if ((!u || u.email !== ADMIN_EMAIL) && !secretOk)
        return send(res, 403, { error: 'Admin only.' });
      const b = await readBody(req).catch(() => ({}));
      try {
        const summary = await blobMigrate.migrateAll(store, { dryRun: b.dryRun !== false });
        return send(res, 200, { ok: true, summary });
      } catch (e) {
        console.error('blob migration failed', e && e.message);
        return send(res, 503, { error: 'Legacy Blob storage is unavailable.',
          code: 'BLOB_UNAVAILABLE', detail: String(e && e.message || e).slice(0, 500) });
      }
    }
    if (route === 'admin/diag-counts' && method === 'POST') {
      // TEMPORARY diagnostic (counts/masked emails only, no content).
      // Gated by a one-time secret whose SHA-256 hash is in code; remove
      // this route after the owner-index investigation.
      const given = String(req.headers['x-diag-secret'] || '');
      if (sha(given) !== 'cd0c25f8a76431788d6f0560261ff5344a6caf3a8ccdb8919f880104e76a3446')
        return send(res, 403, { error: 'Admin only.' });
      const mask = e => { const [a, d] = String(e || '').split('@');
        return (a ? a.slice(0, 2) + '***' + a.slice(-2) : '?') + '@' + (d || '?'); };
      const users = (await Promise.all((await store.list('users/')).map(p => store.getJSON(p)))).filter(Boolean);
      const letters = (await Promise.all((await store.list('letters/')).map(p => store.getJSON(p)))).filter(Boolean);
      const byOwner = {};
      for (const l of letters) { const o = l.ownerId || '(none)';
        const c = byOwner[o] || (byOwner[o] = { letters: 0, published: 0, opened: 0, minCreated: null, maxCreated: null });
        c.letters++; if (isPublished(l)) c.published++; if (l.openedAt) c.opened++;
        if (l.createdAt) { c.minCreated = c.minCreated ? Math.min(c.minCreated, l.createdAt) : l.createdAt;
          c.maxCreated = c.maxCreated ? Math.max(c.maxCreated, l.createdAt) : l.createdAt; } }
      const accounts = [];
      for (const a of users) {
        const prefix = `letter-owners/${a.id}/`;
        const idxPaths = await store.list(prefix);
        const marker = await store.getJSON(`${prefix}.backfilled.json`);
        const own = await ownLetters({ uid: a.id, email: a.email });
        accounts.push({ email: a.email === ADMIN_EMAIL ? a.email : mask(a.email),
          uidTail: String(a.id).slice(-4), joinedAt: a.createdAt || null,
          lastActiveAt: a.lastActiveAt || null, tokenVersion: a.tokenVersion || 0,
          lettersByOwner: (byOwner[a.id] || {}).letters || 0,
          published: (byOwner[a.id] || {}).published || 0,
          minCreated: (byOwner[a.id] || {}).minCreated || null,
          maxCreated: (byOwner[a.id] || {}).maxCreated || null,
          indexEntries: idxPaths.filter(p => !p.endsWith('.backfilled.json')).length,
          markerAt: marker ? marker.at || true : null,
          ownLettersCount: own.length });
      }
      const userIds = new Set(users.map(a => a.id));
      const campaigns = (await Promise.all((await store.list('business-campaigns/'))
        .map(p => store.getJSON(p)))).filter(Boolean);
      const orphans = [];
      for (const [o, c] of Object.entries(byOwner)) {
        if (userIds.has(o)) continue;
        const mine = letters.filter(l => (l.ownerId || '(none)') === o);
        const senderNames = {}, statuses = {};
        for (const l of mine) {
          const s = String(l.senderName || '(blank)').slice(0, 40);
          senderNames[s] = (senderNames[s] || 0) + 1;
          statuses[l.status || '?'] = (statuses[l.status || '?'] || 0) + 1;
        }
        const idxPaths = await store.list(`letter-owners/${o}/`);
        orphans.push({ ownerTail: String(o).slice(-4), letters: c.letters,
          published: c.published, opened: c.opened,
          minCreated: c.minCreated, maxCreated: c.maxCreated,
          senderNames, statuses,
          photos: mine.reduce((n, l) => n + (l.photos || []).length, 0),
          indexEntries: idxPaths.filter(p => !p.endsWith('.backfilled.json')).length,
          marker: idxPaths.some(p => p.endsWith('.backfilled.json')),
          campaigns: campaigns.filter(x => x.ownerId === o).length,
          campaignNames: campaigns.filter(x => x.ownerId === o)
            .map(x => String(x.businessName || '').slice(0, 40)),
          createdTimes: mine.map(l => l.createdAt).sort((a, b) => a - b),
          styles: mine.reduce((m, l) => { const s = l.openingStyle || '?';
            m[s] = (m[s] || 0) + 1; return m; }, {}) });
      }
      const adminClaims = (await Promise.all(
        (await store.list(`user-claims/${sha(ADMIN_EMAIL)}/`)).map(p => store.getJSON(p))))
        .filter(Boolean).map(c => c.createdAt);
      accounts.sort((x, y) => y.lettersByOwner - x.lettersByOwner);
      return send(res, 200, { totalUsers: users.length, totalLetters: letters.length,
        accounts: accounts.filter(a => a.email === ADMIN_EMAIL || a.lettersByOwner > 0),
        orphans, adminClaims });
    }
    if (route === 'admin/stats') {
      const u = await currentUser(req);
      if (!u || u.email !== ADMIN_EMAIL) return send(res, 403, { error: 'Admin only.' });
      const byDay = {};
      let visits = 0;
      for (const s of await Promise.all((await store.list('stats/visits/')).map(p => store.getJSON(p)))) {
        if (s && s.day) { byDay[s.day] = s.count || 0; visits += s.count || 0; }
      }
      const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
      const last7 = Object.entries(byDay).sort().slice(-7).map(([day, count]) => ({ day, count }));
      const users = (await store.list('users/')).length;
      const reports = (await store.list('reports/')).length;
      let letters = 0, draft = 0, published = 0, opened = 0, photos = 0;
      for (const l of await Promise.all((await store.list('letters/')).map(p => store.getJSON(p)))) { if (!l) continue;
        letters++; photos += (l.photos || []).length;
        if (l.openedAt) opened++; else if (isPublished(l)) published++; else draft++;
      }
      const [geoVisitors, geoAccounts] = await Promise.all([
        store.getJSON('stats/geo/visitors.json'), store.getJSON('stats/geo/accounts.json')]);
      return send(res, 200, { stats: {
        visits, visitsToday: byDay[today] || 0, visitsLast7Days: last7,
        users, letters, draft, published, opened, photos, reports,
        locations: { visitors: topGeo(geoVisitors), accounts: topGeo(geoAccounts) },
      } });
    }
    if (route === 'admin/accounts') {
      // Admin-only account list for support/abuse: name/email/joined/activity
      // and letter COUNTS only — never letter content, recipient or hashes.
      const u = await currentUser(req);
      if (!u || u.email !== ADMIN_EMAIL) return send(res, 403, { error: 'Admin only.' });
      const counts = {};
      for (const l of await Promise.all((await store.list('letters/')).map(p => store.getJSON(p)))) { if (!l || !l.ownerId) continue;
        const c = counts[l.ownerId] || (counts[l.ownerId] = { letters: 0, published: 0, opened: 0 });
        c.letters++;
        if (isPublished(l)) c.published++;
        if (l.openedAt) c.opened++;
      }
      const accounts = [];
      for (const a of await Promise.all((await store.list('users/')).map(p => store.getJSON(p)))) { if (!a || !a.email) continue;
        const c = counts[a.id] || { letters: 0, published: 0, opened: 0 };
        accounts.push({
          name: a.displayName || null,
          email: a.email,
          joinedAt: a.createdAt || null,
          lastActiveAt: a.lastActiveAt || null,
          letters: c.letters, published: c.published, opened: c.opened,
        });
      }
      accounts.sort((x, y) => (y.joinedAt || 0) - (x.joinedAt || 0));
      return send(res, 200, { accounts });
    }
    if (route === 'admin/reports') {
      const u = await currentUser(req);
      if (!u || u.email !== ADMIN_EMAIL) return send(res, 403, { error: 'Admin only.' });
      const reports = (await Promise.all((await store.list('reports/')).map(p => store.getJSON(p)))).filter(Boolean);
      return send(res, 200, { reports: reports.sort((a, b) => b.createdAt - a.createdAt) });
    }
    return send(res, 404, { error: 'Not found.' });
  } catch (e) {
    console.error('letters-api error', route, method, e && e.message);
    const msg = String(e && e.message || '');
    // Storage/API failure must never look like a missing letter: it is
    // maintenance (503), and the frontend shows the maintenance popup.
    // LETTER_NOT_FOUND is only sent above after a healthy lookup misses.
    const storageDown = /supabase|blob|store|storage|fetch failed|network|ECONN|ETIMEDOUT|timeout|unauthorized|forbidden|quota|limits-exceeded|suspended/i.test(msg);
    const code = /Cannot find module/.test(msg) ? 'MODULE_MISSING'
      : storageDown ? 'STORAGE_UNAVAILABLE' : 'INTERNAL';
    if (e.message === 'too-large') return send(res, 413, { error: 'Upload too large.', code: 'TOO_LARGE' });
    if (e.code === 'BAD_JSON') return send(res, 400, { error: 'Invalid request.', code: 'BAD_JSON' });
    return send(res, storageDown ? 503 : 500,
      { error: storageDown ? 'Under maintenance — back soon. Your letters are safe.'
                           : 'Something went wrong. Try again.', code });
  }
};

function sanitize(letter, b) {
  if (b.recipient !== undefined) letter.recipient = String(b.recipient).slice(0, 80);
  if (b.nicknames !== undefined) letter.nicknames = (Array.isArray(b.nicknames) ? b.nicknames : String(b.nicknames).split(','))
    .map(s => String(s).trim().slice(0, 80)).filter(Boolean).slice(0, 10);
  if (b.greeting !== undefined) letter.greeting = String(b.greeting).slice(0, 200);
  if (b.body !== undefined) letter.body = String(b.body).slice(0, 20000);
  if (b.signature !== undefined) letter.signature = String(b.signature).slice(0, 120);
  if (b.openingStyle !== undefined) letter.openingStyle = ['wax','trifold','scroll','modern'].includes(b.openingStyle) ? b.openingStyle : 'wax';
  if (b.replyEnabled !== undefined) letter.replyEnabled = b.replyEnabled !== false;
  if (b.senderName !== undefined) letter.senderName = String(b.senderName).slice(0,80);
  return letter;
}
async function deleteLetter(l) {
  for (const p of l.photos || []) await store.del(p.path);
  for (const h of tokenHashes(l)) {
    await store.del(`tokens/${h}.json`);
    await store.putJSON(`revoked-tokens/${h}.json`, { revokedAt: Date.now() });
  }
  // Cascade: replies, reports and lockout records die with the letter.
  for (const p of await store.list(`replies/${l.id}/`)) await store.del(p);
  for (const p of await store.list(`attempts/${l.id}/`)) await store.del(p);
  for (const p of await store.list('reports/')) {
    const r = await store.getJSON(p);
    if (r && r.letterId === l.id) await store.del(p);
  }
  if (l.ownerId) await store.del(`letter-owners/${l.ownerId}/${l.id}.json`);
  await store.del(letterPath(l.id));
}
// Owner index (letter-owners/<uid>/<letterId>) so list/inbox/dashboard/
// delete don't scan every letter. Legacy letters must be backfilled once
// per user, tracked by a marker: backfilling only when the index is EMPTY
// hid every pre-index letter for anyone who created a new letter (which
// writes an index record) before their first list after the index shipped.
async function ownLetters(u) {
  const prefix = `letter-owners/${u.uid}/`;
  // v2 marker: v1 could be written even when index puts silently failed
  // (errors were swallowed), permanently hiding pre-index letters.
  const marker = `${prefix}.backfilled-v2.json`;
  const idx = (await store.list(prefix))
    .filter(p => !p.endsWith('.backfilled.json') && !p.endsWith('.backfilled-v2.json'));
  const indexed = await Promise.all(idx.map(p => {
    const lid = p.split('/').pop().replace(/\.json$/, '');
    return store.getJSON(letterPath(lid));
  }));
  const mine = indexed.filter(l => l && l.ownerId === u.uid);
  // Trust the index only when the v2 backfill completed AND every index
  // record still resolves to a letter owned by this user.
  if (mine.length === idx.length && await store.getJSON(marker)) return mine;
  const all = await Promise.all((await store.list('letters/')).map(p => store.getJSON(p)));
  const seen = new Set(mine.map(l => l.id));
  for (const l of all) {
    if (!l || l.ownerId !== u.uid || seen.has(l.id)) continue;
    seen.add(l.id); mine.push(l);
  }
  // No swallowed errors: if indexing fails, surface maintenance (503)
  // instead of writing the marker over an incomplete index.
  await Promise.all(mine.map(l =>
    store.putJSON(`${prefix}${l.id}.json`, { letterId: l.id })));
  await store.putJSON(marker, { at: Date.now() });
  return mine;
}
