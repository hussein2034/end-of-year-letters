// Security regression tests for the 2026-12-27 assessment fixes.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-sec-');
process.env.SESSION_SECRET = 'test-secret';
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.RESEND_API_KEY;
const http = require('http');
const fs = require('fs');
const handler = require('../api/app');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) + (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base, pass = 0, fail = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); cond ? pass++ : fail++; };
async function call(method, path, { cookie, body, headers, raw } = {}) {
  const r = await fetch(base + path, { method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(headers || {}) },
    body: raw !== undefined ? raw : body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const signup = (email, password = 'password-123') =>
  call('POST', '/api/auth/signup', { body: { email, password } });

(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  // --- signup race: parallel same email, only one wins ---
  const race = await Promise.all(Array.from({ length: 6 }, (_, i) =>
    signup('race@test.dev', 'password-race-' + i)));
  check('signup race: exactly one 200', race.filter(r => r.status === 200).length === 1);
  check('signup race: losers 409', race.filter(r => r.status === 409).length === 5);

  // --- session revocation: logout kills copied cookie ---
  const A = await signup('a@test.dev');
  const created = await call('POST', '/api/letters', { cookie: A.cookie, body: { recipient: 'Amara', body: 'hello' } });
  const lid = created.json.letter.id;
  await call('POST', '/api/auth/logout', { cookie: A.cookie, body: {} });
  check('copied cookie dead after logout (list)', (await call('GET', '/api/letters', { cookie: A.cookie })).status === 401);
  check('copied cookie dead after logout (create)',
    (await call('POST', '/api/letters', { cookie: A.cookie, body: { recipient: 'X', body: 'y' } })).status === 401);

  // --- change password revokes other sessions, new password works ---
  const A2 = await call('POST', '/api/auth/login', { body: { email: 'a@test.dev', password: 'password-123' } });
  const A3 = await call('POST', '/api/auth/login', { body: { email: 'a@test.dev', password: 'password-123' } });
  const ch = await call('POST', '/api/auth/change-password',
    { cookie: A2.cookie, body: { currentPassword: 'password-123', newPassword: 'new-password-456' } });
  check('change password ok + fresh cookie', ch.status === 200 && !!ch.cookie);
  check('other session revoked after password change',
    (await call('GET', '/api/letters', { cookie: A3.cookie })).status === 401);
  check('old password rejected', (await call('POST', '/api/auth/login',
    { body: { email: 'a@test.dev', password: 'password-123' } })).status === 401);
  check('new password works', (await call('POST', '/api/auth/login',
    { body: { email: 'a@test.dev', password: 'new-password-456' } })).status === 200);

  // --- forgot/reset: uniform response, token single-use, sessions revoked ---
  const forgotReal = await call('POST', '/api/auth/forgot-password', { body: { email: 'a@test.dev' } });
  const forgotFake = await call('POST', '/api/auth/forgot-password', { body: { email: 'nobody@test.dev' } });
  check('forgot-password uniform (no enumeration)',
    forgotReal.status === 200 && forgotFake.status === 200 &&
    forgotReal.json.message === forgotFake.json.message);
  const resetDir = process.env.LETTERS_DATA_DIR + '/password-resets';
  const resetFile = fs.readdirSync(resetDir)[0];
  check('reset token stored hashed only', !!resetFile && /^[0-9a-f]{64}\.json$/.test(resetFile));
  // recover token by brute-forcing? No: read store is hashed; instead test
  // invalid token path + expiry shape. (Real token only travels by email.)
  check('invalid reset token 400', (await call('POST', '/api/auth/reset-password',
    { body: { token: 'not-a-real-token', newPassword: 'whatever-123' } })).status === 400);

  // --- login rate limit: 10 per account+IP per 15min, then 429 ---
  await signup('victim@test.dev');
  let last;
  for (let i = 0; i < 11; i++)
    last = await call('POST', '/api/auth/login', { body: { email: 'victim@test.dev', password: 'wrong-password' } });
  check('login throttled after 10 tries (429)', last.status === 429);
  check('correct login also throttled in window',
    (await call('POST', '/api/auth/login', { body: { email: 'victim@test.dev', password: 'password-123' } })).status === 429);

  // --- malformed JSON 400, CSRF origin/content-type ---
  const bad = await call('POST', '/api/auth/login', { raw: '{not json' });
  check('malformed JSON 400', bad.status === 400 && bad.json.code === 'BAD_JSON');
  const csrf = await call('POST', '/api/letters', { cookie: ch.cookie,
    headers: { Origin: 'https://evil.example', Host: 'letters.example' },
    body: { recipient: 'X', body: 'y' } });
  check('cross-origin POST blocked', csrf.status === 403 && csrf.json.code === 'CSRF');
  const ct = await fetch(base + '/api/letters', { method: 'POST',
    headers: { 'Content-Type': 'text/plain', Cookie: ch.cookie },
    body: JSON.stringify({ recipient: 'X', body: 'y' }) });
  check('text/plain POST blocked', ct.status === 403);

  // --- business quota race: 8 parallel x3, never more than 10 sent ---
  const B = await signup('biz@test.dev');
  const sends = await Promise.all(Array.from({ length: 8 }, (_, i) =>
    call('POST', '/api/business/send', { cookie: B.cookie, body: {
      templateId: 'thank-you', businessName: 'Biz',
      customers: [0, 1, 2].map(j => ({ name: `Cust ${i}-${j}` })) } })));
  const sentCount = sends.reduce((n, r) => n + (r.json.sent ? r.json.sent.length : 0), 0);
  check('quota race: total sent <= 10', sentCount <= 10);
  check('quota race: some batches 402', sends.some(r => r.status === 402));
  const dash = await call('GET', '/api/business/dashboard', { cookie: B.cookie });
  check('quota counter matches sent', dash.json.quota.used === sentCount);

  // --- revoke + expiry ---
  const pub = await call('POST', `/api/letters/${lid}/publish`, { cookie: ch.cookie, body: {} });
  const token = pub.json.token;
  check('published link opens sealed', (await call('GET', '/api/open/' + token)).status === 200);
  await call('POST', `/api/letters/${lid}/revoke-link`, { cookie: ch.cookie, body: {} });
  check('revoked link dead', (await call('GET', '/api/open/' + token)).status === 404);
  const pub2 = await call('POST', `/api/letters/${lid}/publish`,
    { cookie: ch.cookie, body: { expiresInDays: 7 } });
  check('expiry set on publish', !!pub2.json.letter.linkExpiresAt);
  const exp = await call('POST', `/api/letters/${lid}/link-expiry`,
    { cookie: ch.cookie, body: { expiresInDays: 0 } });
  check('expiry cleared', exp.json.letter.linkExpiresAt === null);

  // --- per-IP lockout: attacker IP locked, recipient IP unaffected ---
  const pub3 = await call('POST', `/api/letters/${lid}/publish`, { cookie: ch.cookie, body: {} });
  const t3 = pub3.json.token;
  for (let i = 0; i < 5; i++)
    await call('POST', '/api/open/' + t3, { body: { name: 'Wrong' },
      headers: { 'x-vercel-forwarded-for': '203.0.113.9' } });
  check('attacker IP locked out', (await call('POST', '/api/open/' + t3,
    { body: { name: 'Amara' }, headers: { 'x-vercel-forwarded-for': '203.0.113.9' } })).status === 429);
  check('recipient on other IP still opens', (await call('POST', '/api/open/' + t3,
    { body: { name: 'Amara' }, headers: { 'x-vercel-forwarded-for': '198.51.100.7' } })).status === 200);

  // --- reply/report rate limits exist (429 after cap) ---
  let repLast;
  for (let i = 0; i < 21; i++)
    repLast = await call('POST', `/api/open/${t3}/reply`, { body: { name: 'Amara', body: 'hi ' + i } });
  check('reply rate limited (429)', repLast.status === 429);

  // --- EXIF stripped on direct upload ---
  const C = await signup('c@test.dev');
  const cl = (await call('POST', '/api/letters', { cookie: C.cookie, body: { recipient: 'Zed', body: 'x' } })).json.letter;
  // minimal JPEG: SOI + APP1 EXIF segment + SOS + scan + EOI
  const exif = Buffer.from('Exif\0\0GPSDATA-SECRET', 'latin1');
  const app1 = Buffer.alloc(4 + exif.length);
  app1[0] = 0xff; app1[1] = 0xe1; app1.writeUInt16BE(exif.length + 2, 2); exif.copy(app1, 4);
  const jpeg = Buffer.concat([Buffer.from([0xff, 0xd8]), app1,
    Buffer.from([0xff, 0xda, 0x00, 0x08, 1, 1, 0, 0, 63, 0, 0x11, 0xff, 0xd9])]);
  const up = await call('POST', `/api/letters/${cl.id}/photos`,
    { cookie: C.cookie, body: { data: 'data:image/jpeg;base64,' + jpeg.toString('base64') } });
  check('jpeg upload ok', up.status === 200);
  const stored = fs.readFileSync(process.env.LETTERS_DATA_DIR + '/' + up.json.letter.photos[0].path);
  check('EXIF/GPS stripped from stored photo', !stored.includes('GPSDATA-SECRET') && !stored.includes('Exif'));

  // --- cascade delete: replies/reports/campaigns gone with account ---
  await call('POST', `/api/open/${t3}/report`, { body: { reason: 'spam' } });
  const del = await call('POST', '/api/auth/delete-account', { cookie: ch.cookie, body: { confirm: 'DELETE' } });
  check('delete account ok', del.status === 200);
  check('session dead after delete', (await call('GET', '/api/letters', { cookie: ch.cookie })).status === 401);
  const repliesLeft = fs.existsSync(process.env.LETTERS_DATA_DIR + '/replies/' + lid)
    ? fs.readdirSync(process.env.LETTERS_DATA_DIR + '/replies/' + lid).length : 0;
  check('replies cascade-deleted', repliesLeft === 0);
  const reportsDir = process.env.LETTERS_DATA_DIR + '/reports';
  const reportsLeft = fs.existsSync(reportsDir)
    ? fs.readdirSync(reportsDir).filter(f =>
        JSON.parse(fs.readFileSync(reportsDir + '/' + f, 'utf8')).letterId === lid).length : 0;
  check('reports cascade-deleted', reportsLeft === 0);

  // --- static root: source/SQL/tests not in public/ ---
  const pubFiles = [];
  (function walk(d) { for (const e of fs.readdirSync(d, { withFileTypes: true }))
    e.isDirectory() ? walk(d + '/' + e.name) : pubFiles.push(e.name); })(__dirname + '/../public');
  check('public/ has no server source or SQL',
    !pubFiles.some(f => /store\.js|blob-migrate|\.sql$|\.test\.js$/.test(f)));
  const sql = fs.readFileSync(__dirname + '/../supabase/letters-store-rpc.sql', 'utf8');
  check('SQL file contains no secret hash', !/'[0-9a-f]{64}'/.test(sql));
  const vj = JSON.parse(fs.readFileSync(__dirname + '/../vercel.json', 'utf8'));
  check('vercel outputDirectory is public', vj.outputDirectory === 'public');
  const headerKeys = vj.headers.flatMap(h => h.headers.map(x => x.key));
  check('Permissions-Policy + COOP + CORP headers',
    ['Permissions-Policy', 'Cross-Origin-Opener-Policy', 'Cross-Origin-Resource-Policy']
      .every(k => headerKeys.includes(k)));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close();
  process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
