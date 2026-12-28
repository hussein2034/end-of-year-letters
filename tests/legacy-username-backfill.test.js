// Pre-fix legacy usernames: profile-only, MixedCase path, missing
// visibility, explicit private. Backfill must make them findable /
// sendable without overriding privacy or stealing names.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-legacy-');
process.env.SESSION_SECRET = 'test-secret';
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.SUPABASE_ANON_KEY; delete process.env.LETTERS_STORE_SECRET;
const fs = require('fs'), path = require('path'), http = require('http');
const handler = require('../api/app');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) +
    (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base, pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); c ? pass++ : fail++; };
async function call(method, p, { cookie, body } = {}) {
  const r = await fetch(base + p, { method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const root = process.env.LETTERS_DATA_DIR;
const writeJSON = (rel, o) => { const f = path.join(root, rel);
  fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };
const exists = rel => fs.existsSync(path.join(root, rel));
const readJSON = rel => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));

(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const sender = await call('POST', '/api/auth/signup',
    { body: { email: 'sender@legacy.dev', password: 'password-s1', name: 'Sender S' } });
  const mohammed = await call('POST', '/api/auth/signup',
    { body: { email: 'm@legacy.dev', password: 'password-m1', name: 'Mohammed S O' } });
  const mixed = await call('POST', '/api/auth/signup',
    { body: { email: 'x@legacy.dev', password: 'password-x1', name: 'Mixed Case' } });
  const priv = await call('POST', '/api/auth/signup',
    { body: { email: 'p@legacy.dev', password: 'password-p1', name: 'Private P' } });
  const uidOf = async c => {
    // uid is not exposed by API; recover via a claim-free profile file scan
    // after forcing profile creation, matching displayName.
    await call('GET', '/api/profile/me', { cookie: c.cookie });
    return null;
  };
  // Force profile docs, then rewrite them as pre-fix legacy shapes.
  for (const c of [mohammed, mixed, priv]) await call('POST', '/api/profile', { cookie: c.cookie, body: {} });
  const profFiles = fs.readdirSync(path.join(root, 'profiles'));
  const byName = {};
  for (const f of profFiles) { const pr = readJSON('profiles/' + f); byName[pr.displayName] = pr; }
  const mUid = byName['Mohammed S O'].uid, xUid = byName['Mixed Case'].uid, pUid = byName['Private P'].uid;
  check('seed uids found', !!(mUid && xUid && pUid));

  // Mohammed: profile-only, MixedCase username, visibility missing.
  writeJSON(`profiles/${mUid}.json`, { uid: mUid, username: 'Mohammed.S.O',
    displayName: 'Mohammed S O', bio: '', allowDirectLetters: true,
    allowAnonymousDirectLetters: true, directFrom: 'everyone', createdAt: Date.now() - 86400e3 });
  // Mixed: only a MixedCase username path, profile has no username.
  writeJSON(`usernames/Mixed.Case.json`, { username: 'Mixed.Case', uid: xUid, claimedAt: Date.now() - 86400e3 });
  writeJSON(`profiles/${xUid}.json`, { uid: xUid, username: null, displayName: 'Mixed Case',
    bio: '', visibility: 'public', allowDirectLetters: true,
    allowAnonymousDirectLetters: true, directFrom: 'everyone' });
  // Private: profile-only but explicitly private — must stay hidden.
  writeJSON(`profiles/${pUid}.json`, { uid: pUid, username: 'Private.Person',
    displayName: 'Private P', bio: '', visibility: 'private', allowDirectLetters: true,
    allowAnonymousDirectLetters: true, directFrom: 'everyone', createdAt: Date.now() - 86400e3 });

  const search = await call('GET', '/api/users/search?q=' + encodeURIComponent('Mohammed.S.O'),
    { cookie: sender.cookie });
  check('search finds profile-only Mohammed.S.O', search.json.users.length === 1 &&
    search.json.users[0].username === 'mohammed.s.o' && !('uid' in search.json.users[0]));
  check('canonical record backfilled', exists('usernames/mohammed.s.o.json') &&
    readJSON('usernames/mohammed.s.o.json').uid === mUid);
  check('profile normalized public', readJSON(`profiles/${mUid}.json`).username === 'mohammed.s.o' &&
    readJSON(`profiles/${mUid}.json`).visibility === 'public');
  const search2 = await call('GET', '/api/users/search?q=mixed.case', { cookie: sender.cookie });
  check('search finds MixedCase path user', search2.json.users.some(u => u.username === 'mixed.case'));
  check('mixed canonical + duplicate removed', exists('usernames/mixed.case.json') &&
    !exists('usernames/Mixed.Case.json'));
  const search3 = await call('GET', '/api/users/search?q=private.person', { cookie: sender.cookie });
  check('explicit private stays hidden', search3.json.users.length === 0 &&
    readJSON(`profiles/${pUid}.json`).visibility === 'private');
  const avail = await call('GET', '/api/users/availability?username=Mohammed.S.O',
    { cookie: sender.cookie });
  check('legacy name not available to others', avail.json.available === false);
  const steal = await call('POST', '/api/profile/username',
    { cookie: sender.cookie, body: { username: 'Mohammed.S.O' } });
  check('legacy name cannot be stolen', steal.status === 409);

  // Send to legacy username lands in inbox.
  const letter = (await call('POST', '/api/letters', { cookie: sender.cookie, body: {
    recipient: 'Mohammed', greeting: 'Dear Mohammed,', body: 'LEGACY HELLO', signature: '— S' } })).json.letter;
  const sent = await call('POST', `/api/letters/${letter.id}/send-direct`,
    { cookie: sender.cookie, body: { username: 'Mohammed.S.O' } });
  check('send to Mohammed.S.O works', sent.status === 200 && sent.json.username === 'mohammed.s.o');
  const inbox = await call('GET', '/api/direct-inbox', { cookie: mohammed.cookie });
  check('letter lands in Mohammed inbox', inbox.json.items.length === 1 &&
    inbox.json.items[0].state === 'pending');
  const me = await call('GET', '/api/profile/me', { cookie: mohammed.cookie });
  check('profile shows username', me.json.profile.username === 'mohammed.s.o');

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
