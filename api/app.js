// End-of-Year Letters API. All content checks happen server-side.
// Recipient initial payload contains NO letter content.
const crypto = require('crypto');
const store = require('../lib/store');
const blobMigrate = require('../lib/blob-migrate');

const ADMIN_EMAIL = (process.env.ADMIN_EMAIL || 'husseinkuti2020@gmail.com').toLowerCase();
const SECRET = () => process.env.SESSION_SECRET || 'dev-only-secret-change-me';
const MAX_PHOTO = 8 * 1024 * 1024; // after client-side compression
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
function verifySecret(secret, stored) {
  if (!stored) return false;
  const [, salt, hash] = stored.split(':');
  const calc = crypto.scryptSync(String(secret), salt, 64);
  return crypto.timingSafeEqual(calc, Buffer.from(hash, 'hex'));
}
function sessionCookie(user) {
  const payload = Buffer.from(JSON.stringify({ uid: user.id, email: user.email, name: user.displayName || null, exp: Date.now() + 30 * 864e5 })).toString('base64url');
  return `session=${payload}.${hmac(payload)}; HttpOnly; Path=/; Max-Age=${30 * 86400}; SameSite=Lax${process.env.NODE_ENV === 'production' ? '; Secure' : ''}`;
}
function currentUser(req) {
  const m = /(?:^|;\s*)session=([^;]+)/.exec(req.headers.cookie || '');
  if (!m) return null;
  const [payload, sig] = m[1].split('.');
  if (!payload || sig !== hmac(payload)) return null;
  try { const u = JSON.parse(Buffer.from(payload, 'base64url').toString()); return u.exp > Date.now() ? u : null; }
  catch (e) { return null; }
}
function send(res, code, obj, headers) {
  res.writeHead(code, Object.assign({ 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }, headers || {}));
  res.end(JSON.stringify(obj));
}
function readBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0; const chunks = [];
    req.on('data', c => { size += c.length; if (size > 12 * 1024 * 1024) reject(new Error('too-large')); else chunks.push(c); });
    req.on('end', () => { try { resolve(chunks.length ? JSON.parse(Buffer.concat(chunks).toString()) : {}); } catch (e) { reject(e); } });
    req.on('error', reject);
  });
}
const userPath = email => `users/${sha(norm(email))}.json`;
const letterPath = lid => `letters/${lid}.json`;
async function ownLetter(req, res, lid) {
  const u = currentUser(req);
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

// Recipient lookup with legacy-Blob fallback. A token missing from the new
// store may be an older letter still in the suspended Blob store: try to
// migrate it on demand (token + letter + photos, hashes preserved). If Blob
// is unreachable we cannot prove the letter does not exist, so callers must
// answer 503 temporarily-unavailable (maintenance popup), never not-found.
async function findLetterByToken(tokenHash) {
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
    if (route === 'status' || route === 'health')
      return send(res, 200, { ok: true, maintenance: process.env.MAINTENANCE_MODE === '1' });
    if (route === 'boot') { // one round-trip: maintenance + session (perf)
      const u = currentUser(req);
      return send(res, 200, { ok: true, maintenance: process.env.MAINTENANCE_MODE === '1',
        user: u ? { email: u.email, name: u.name || null, admin: u.email === ADMIN_EMAIL } : null });
    }
    if (process.env.MAINTENANCE_MODE === '1')
      return send(res, 503, { error: 'Under maintenance — back soon. Your letters are safe.', code: 'maintenance' });
    // ---------- auth ----------
    if (route === 'auth/signup' && method === 'POST') {
      const b = await readBody(req);
      const email = norm(b.email);
      if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return send(res, 400, { error: 'Enter a valid email.' });
      if (String(b.password || '').length < 8) return send(res, 400, { error: 'Password needs at least 8 characters.' });
      if (await store.getJSON(userPath(email))) return send(res, 409, { error: 'Account exists. Log in instead.' });
      const displayName = String(b.displayName || b.name || '').trim().replace(/\s+/g, ' ').slice(0, 80) || null;
      const now = Date.now();
      const user = { id: id(), email, displayName, passHash: hashSecret(b.password), createdAt: now, lastActiveAt: now };
      await store.putJSON(userPath(email), user);
      await recordGeo('accounts', req); // aggregate only, not tied to this account
      return send(res, 200, { email, name: displayName }, { 'Set-Cookie': sessionCookie(user) });
    }
    if (route === 'auth/login' && method === 'POST') {
      const b = await readBody(req);
      const user = await store.getJSON(userPath(b.email || ''));
      if (!user) return send(res, 401, { error: 'Email or password is wrong.', code: process.env.LEGACY_POPUPS === '0' ? undefined : 'OLD_ACCOUNT_OR_WRONG' });
      if (!verifySecret(b.password || '', user.passHash)) return send(res, 401, { error: 'Email or password is wrong.' });
      user.lastActiveAt = Date.now();
      await store.putJSON(userPath(user.email), user);
      return send(res, 200, { email: user.email, name: user.displayName || null }, { 'Set-Cookie': sessionCookie(user) });
    }
    if (route === 'auth/logout' && method === 'POST')
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax' });
    if (route === 'auth/me') {
      const u = currentUser(req);
      return send(res, 200, { user: u ? { email: u.email, name: u.name || null, admin: u.email === ADMIN_EMAIL } : null });
    }
    if (route === 'auth/delete-account' && method === 'POST') {
      const u = currentUser(req); if (!u) return send(res, 401, { error: 'Log in first.' });
      const b = await readBody(req);
      if (b.confirm !== 'DELETE') return send(res, 400, { error: 'Type DELETE to confirm.' });
      for (const p of await store.list('letters/')) {
        const l = await store.getJSON(p);
        if (l && l.ownerId === u.uid) await deleteLetter(l);
      }
      await store.del(userPath(u.email));
      return send(res, 200, { ok: true }, { 'Set-Cookie': 'session=; HttpOnly; Path=/; Max-Age=0; SameSite=Lax' });
    }

    // ---------- creator letters ----------
    if (route === 'letters' && method === 'GET') {
      const u = currentUser(req); if (!u) return send(res, 401, { error: 'Log in first.' });
      const all = await Promise.all((await store.list('letters/')).map(p => store.getJSON(p)));
      const mine = all.filter(l => l && l.ownerId === u.uid).map(publicLetter);
      mine.sort((a, b) => b.updatedAt - a.updatedAt);
      return send(res, 200, { letters: mine });
    }
    if (route === 'letters' && method === 'POST') {
      const u = currentUser(req); if (!u) return send(res, 401, { error: 'Log in to save or publish.' });
      const b = await readBody(req);
      const letter = sanitize({
        id: id(), ownerId: u.uid, status: 'draft', photos: [], tokenHash: null, rev: 0,
        attempts: { count: 0, lockedUntil: 0 }, openedAt: null, createdAt: Date.now(), updatedAt: Date.now(),
      }, b);
      await store.putJSON(letterPath(letter.id), letter);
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
      l.tokenHashes = [...tokenHashes(l), sha(token)].slice(-25);
      l.tokenHash = sha(token); l.status = l.openedAt ? 'opened' : 'ready'; l.updatedAt = Date.now();
      l.attempts = { count: 0, lockedUntil: 0 };
      await store.putJSON(`tokens/${l.tokenHash}.json`, { letterId: l.id });
      await store.putJSON(letterPath(l.id), l);
      return send(res, 200, { token, letter: publicLetter(l) });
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
      const pid = id();
      const pathname = `photos/${l.id}/${pid}.${TYPES[mime]}`;
      await store.put(pathname, buf, mime);
      l.photos.push({ id: pid, path: pathname, mime, caption: String(b.caption || '').slice(0, 120), note: String(b.note || '').slice(0, 600), order: l.photos.length });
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
      const u = currentUser(req);
      const ip = String(req.headers['x-forwarded-for'] || req.socket?.remoteAddress || 'unknown').split(',')[0].trim();
      const day = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Lagos' }).format(new Date());
      const rlPath = `stats/ai/${day}-${sha(u ? 'user:' + u.uid : 'ip:' + ip).slice(0, 24)}.json`;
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
      if (found.unavailable) return oldUnavailable(res);
      const l = found.letter;
      if (!l) return send(res, 404, { error: 'This letter link was not found. It may be incomplete, or the letter may have been deleted. Ask the sender to copy and resend the full link.', code: 'LETTER_NOT_FOUND' });
      return send(res, 200, { sealed: true, openingStyle: l.openingStyle||'wax', replyEnabled: l.replyEnabled!==false, business: l.business||null });
    }
    if (rm && method === 'POST') {
      const found = await findLetterByToken(sha(rm[1]));
      if (found.unavailable) return oldUnavailable(res);
      const l = found.letter;
      if (!l) return send(res, 404, { error: 'This letter link was not found. It may be incomplete, or the letter may have been deleted. Ask the sender to copy and resend the full link.', code: 'LETTER_NOT_FOUND' });
      if (l.attempts.lockedUntil > Date.now())
        return send(res, 429, { error: 'Too many tries. Wait a few minutes and try again.' });
      const b = await readBody(req);
      const names = [l.recipient, ...(l.nicknames || [])].map(norm);
      const nameOk = names.includes(norm(b.name));
      // Re-read before writing attempts/openedAt so this whole-record write
      // can never revert a correction the sender just saved/republished.
      const fresh = await store.getJSON(letterPath(l.id)) || l;
      fresh.attempts = fresh.attempts || { count: 0, lockedUntil: 0 };
      if (!nameOk) {
        fresh.attempts.count += 1;
        if (fresh.attempts.count >= 5) { fresh.attempts.lockedUntil = Date.now() + 15 * 60e3; fresh.attempts.count = 0; }
        await store.putJSON(letterPath(fresh.id), fresh);
        return send(res, 403, { error: 'That name does not match this letter. Try again.' });
      }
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
      if (found.unavailable) return oldUnavailable(res);
      if (!found.letter) return send(res, 404, { error: 'This letter link was not found.', code: 'LETTER_NOT_FOUND' });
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
      if (found.unavailable) return oldUnavailable(res);
      const l = found.letter;
      if (!l) return send(res, 404, { error: 'This letter link was not found.', code: 'LETTER_NOT_FOUND' });
      if (l.replyEnabled === false) return send(res, 403, { error: 'Replies are closed for this letter.' });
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
      const u=currentUser(req); if(!u) return send(res,401,{error:'Log in first.'});
      const letters=(await Promise.all((await store.list('letters/')).map(p=>store.getJSON(p))))
        .filter(l=>l&&l.ownerId===u.uid);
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
    async function quota(u){const m=monthKey();const rec=await store.getJSON(`business-usage/${u.uid}/${m}.json`);const used=rec?.count||0;return{used,limit:10,remaining:Math.max(0,10-used),resetsAt:resetsAt(),month:m};}
    if(route==='business/templates') return send(res,200,{templates:TEMPLATES});
    if(route==='business/dashboard'&&method==='GET'){
      const u=currentUser(req); if(!u) return send(res,401,{error:'Log in first.'});
      const [q,campaigns,letters]=await Promise.all([quota(u),
        Promise.all((await store.list('business-campaigns/')).map(p=>store.getJSON(p))),
        Promise.all((await store.list('letters/')).map(p=>store.getJSON(p)))]);
      const mine=campaigns.filter(c=>c&&c.ownerId===u.uid).sort((a,b)=>b.createdAt-a.createdAt);
      const bl=letters.filter(l=>l&&l.ownerId===u.uid&&l.business);
      let replied=0; await Promise.all(bl.map(async l=>{replied+=(await store.list(`replies/${l.id}/`)).length;}));
      return send(res,200,{quota:q,campaigns:mine,stats:{sent:bl.length,opened:bl.filter(l=>l.openedAt).length,replied}});
    }
    if(route==='business/send'&&method==='POST'){
      const u=currentUser(req); if(!u) return send(res,401,{error:'Log in first.'});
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
      const brandColor=/^#[0-9a-f]{6}$/i.test(b.brandColor||'')?b.brandColor:'#6d1220';
      const offer=String(b.offer||'').slice(0,200);
      const template={id:tpl.id,name:tpl.name,greeting:String(b.greeting||tpl.greeting).slice(0,200),
        body:String(b.body||tpl.body).slice(0,5000),signature:String(b.signature||tpl.signature).slice(0,120)};
      const cid=id(); const campaign={id:cid,ownerId:u.uid,businessName,brandColor,offer,template,
        customerCount:customers.length,createdAt:Date.now()};
      // reserve quota first (server-side), roll back on failure
      const usagePath=`business-usage/${u.uid}/${q.month}.json`;
      await store.putJSON(usagePath,{month:q.month,count:q.used+customers.length,updatedAt:Date.now()});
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
          sent.push({name:c.name,email:c.email||null,letterId:letter.id,token});
        }
        return send(res,200,{campaign,quota:await quota(u),sent});
      }catch(e){ await store.putJSON(usagePath,{month:q.month,count:q.used,updatedAt:Date.now()}); throw e; }
    }
    // ---------- analytics counter (aggregate only, no personal data) ----------
    if (route === 'visit' && method === 'POST') {
      // Counts one visit per browser session (client dedupes). Stores only a
      // per-day total — no IP, user-agent, email or identifier is saved.
      const ua = String(req.headers['user-agent'] || '');
      if (/bot|crawl|spider|preview|headless|lighthouse/i.test(ua)) return send(res, 200, { ok: true, counted: false });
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
      const u = currentUser(req);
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
    if (route === 'admin/stats') {
      const u = currentUser(req);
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
      const u = currentUser(req);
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
      const u = currentUser(req);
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
  for (const h of tokenHashes(l)) await store.del(`tokens/${h}.json`);
  await store.del(letterPath(l.id));
}
