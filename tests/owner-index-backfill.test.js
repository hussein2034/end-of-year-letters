// Regression: pre-index letters must not disappear when a user creates a
// new letter (writing one index record) before their first list.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-idx-');
process.env.SESSION_SECRET = 'test-secret-owner-index';
delete process.env.BLOB_READ_WRITE_TOKEN;
const http = require('http');
const fs = require('fs');
const path = require('path');
const handler = require('../api/app');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) + (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base, pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); c ? pass++ : fail++; };
async function call(method, p, { cookie, body } = {}) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})), cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const A = await call('POST', '/api/auth/signup', { body: { email: 'idx@test.dev', password: 'password-123' } });
  const userFile = fs.readdirSync(path.join(process.env.LETTERS_DATA_DIR, 'users'))[0];
  const uid = JSON.parse(fs.readFileSync(path.join(process.env.LETTERS_DATA_DIR, 'users', userFile), 'utf8')).id;
  // Simulate a legacy letter: record exists, no owner-index entry.
  const legacy = { id: 'legacy-letter-1', ownerId: uid, status: 'ready', photos: [], recipient: 'Old', body: 'legacy', nicknames: [], attempts: { count: 0, lockedUntil: 0 }, openedAt: null, createdAt: 1, updatedAt: 1, rev: 0, tokenHash: null };
  fs.mkdirSync(path.join(process.env.LETTERS_DATA_DIR, 'letters'), { recursive: true });
  fs.writeFileSync(path.join(process.env.LETTERS_DATA_DIR, 'letters', legacy.id + '.json'), JSON.stringify(legacy));
  // Creating a new letter first writes a partial index (the bug trigger).
  const created = await call('POST', '/api/letters', { cookie: A.cookie, body: { recipient: 'New', body: 'new' } });
  check('create ok', created.status === 200);
  const list = await call('GET', '/api/letters', { cookie: A.cookie });
  const ids = (list.json.letters || []).map(l => l.id);
  check('legacy letter still listed after new create', ids.includes(legacy.id));
  check('new letter listed', ids.includes(created.json.letter.id));
  check('exactly 2 letters', ids.length === 2);
  const list2 = await call('GET', '/api/letters', { cookie: A.cookie });
  check('second list stable (marker path)', (list2.json.letters || []).length === 2);
  // Poisoned v1 marker + missing index entry must not hide the letter:
  // v2 marker forces one rescan that merges legacy records back in.
  const idxDir = path.join(process.env.LETTERS_DATA_DIR, 'letter-owners', uid);
  fs.rmSync(path.join(idxDir, legacy.id + '.json'));
  fs.rmSync(path.join(idxDir, '.backfilled-v2.json'), { force: true });
  fs.writeFileSync(path.join(idxDir, '.backfilled.json'), JSON.stringify({ at: 1 }));
  const list3 = await call('GET', '/api/letters', { cookie: A.cookie });
  check('poisoned v1 marker rescans and restores legacy letter',
    (list3.json.letters || []).map(l => l.id).includes(legacy.id));
  // Delete-account must remove pre-index letters too, leaving no orphans.
  fs.rmSync(path.join(idxDir, legacy.id + '.json'));
  const del = await call('POST', '/api/auth/delete-account',
    { cookie: A.cookie, body: { confirm: 'DELETE' } });
  check('delete account ok', del.status === 200);
  const remaining = fs.existsSync(path.join(process.env.LETTERS_DATA_DIR, 'letters'))
    ? fs.readdirSync(path.join(process.env.LETTERS_DATA_DIR, 'letters')) : [];
  check('no orphan letters after delete', remaining.length === 0);
  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})();
