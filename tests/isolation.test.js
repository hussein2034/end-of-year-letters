// Isolation + recipient security tests against the real API handler (local fs store).
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-test-');
process.env.SESSION_SECRET = 'test-secret';
delete process.env.BLOB_READ_WRITE_TOKEN;
const http = require('http');
const handler = require('../api/app');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) + (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base, pass = 0, fail = 0;
const check = (name, cond) => { console.log((cond ? 'PASS' : 'FAIL') + ' ' + name); cond ? pass++ : fail++; };
async function call(method, path, { cookie, body } = {}) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = await r.text();
  let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const A = await call('POST', '/api/auth/signup', { body: { email: 'a@test.dev', password: 'password-a1' } });
  const B = await call('POST', '/api/auth/signup', { body: { email: 'b@test.dev', password: 'password-b1' } });
  check('signup A+B', A.status === 200 && B.status === 200);
  const created = await call('POST', '/api/letters', { cookie: A.cookie, body: {
    recipient: 'Amara', nicknames: ['Ama'], greeting: 'Dearest Amara,', body: 'SECRET BODY TEXT', signature: '— H.', pin: '1234' } });
  const lid = created.json.letter.id;
  check('A creates letter, no pinHash leaked', created.status === 200 && !JSON.stringify(created.json).includes('scrypt'));
  const up = await call('POST', `/api/letters/${lid}/photos`, { cookie: A.cookie, body: { data: PNG, caption: 'Us', note: 'note text' } });
  check('A uploads photo', up.status === 200 && up.json.letter.photos.length === 1);
  const badType = await call('POST', `/api/letters/${lid}/photos`, { cookie: A.cookie,
    body: { data: 'data:text/plain;base64,' + Buffer.from('not an image').toString('base64') } });
  check('non-image upload rejected (magic bytes)', badType.status === 400);

  // B cannot touch A's data
  check('B list empty', (await call('GET', '/api/letters', { cookie: B.cookie })).json.letters.length === 0);
  check('B edit A letter -> 404', (await call('PUT', `/api/letters/${lid}`, { cookie: B.cookie, body: { body: 'hacked' } })).status === 404);
  check('B delete A letter -> 404', (await call('DELETE', `/api/letters/${lid}`, { cookie: B.cookie })).status === 404);
  check('B publish A letter -> 404', (await call('POST', `/api/letters/${lid}/publish`, { cookie: B.cookie })).status === 404);
  check('B upload to A letter -> 404', (await call('POST', `/api/letters/${lid}/photos`, { cookie: B.cookie, body: { data: PNG } })).status === 404);
  const pid = up.json.letter.photos[0].id;
  check('B read A photo -> 404', (await call('GET', `/api/photo-owner?letter=${lid}&photo=${pid}`, { cookie: B.cookie })).status === 404);
  check('anon create -> 401', (await call('POST', '/api/letters', { body: { recipient: 'X', body: 'y' } })).status === 401);
  check('A letter intact after B attempts',
    (await call('GET', '/api/letters', { cookie: A.cookie })).json.letters[0].body === 'SECRET BODY TEXT');

  // recipient flow
  const pub = await call('POST', `/api/letters/${lid}/publish`, { cookie: A.cookie });
  const token = pub.json.token;
  check('publish token long', token && token.length >= 40);
  const sealed = await call('GET', `/api/open/${token}`);
  check('sealed payload has NO content', sealed.status === 200 && !JSON.stringify(sealed.json).includes('SECRET') && sealed.json.hasPin === true);
  const wrong = await call('POST', `/api/open/${token}`, { body: { name: 'Amara', pin: '9999' } });
  check('wrong PIN -> 403 no content', wrong.status === 403 && !JSON.stringify(wrong.json).includes('SECRET'));
  const wrongName = await call('POST', `/api/open/${token}`, { body: { name: 'Stranger', pin: '1234' } });
  check('wrong name -> 403', wrongName.status === 403);
  const ok = await call('POST', `/api/open/${token}`, { body: { name: '  AMA ', pin: '1234' } });
  check('nickname+case/space-insensitive unlock', ok.status === 200 && ok.json.body === 'SECRET BODY TEXT');
  check('signed photo url issued', ok.json.photos[0].url.includes('sig='));
  const photoRes = await fetch(base + ok.json.photos[0].url);
  check('signed photo fetch 200', photoRes.status === 200);
  const tampered = await fetch(base + ok.json.photos[0].url.replace(/sig=[^&]+/, 'sig=forged'));
  check('forged photo sig -> 403', tampered.status === 403);
  check('status opened', (await call('GET', '/api/letters', { cookie: A.cookie })).json.letters[0].status === 'opened');

  // lockout: 5 wrong tries
  for (let i = 0; i < 5; i++) await call('POST', `/api/open/${token}`, { body: { name: 'Amara', pin: '0000' } });
  check('lockout after 5 fails -> 429 even correct',
    (await call('POST', `/api/open/${token}`, { body: { name: 'Amara', pin: '1234' } })).status === 429);

  // report + admin gate
  check('report accepted', (await call('POST', `/api/open/${token}/report`, { body: { reason: 'test report' } })).status === 200);
  check('non-admin reports -> 403', (await call('GET', '/api/admin/reports', { cookie: B.cookie })).status === 403);
  const admin = await call('POST', '/api/auth/signup', { body: { email: 'husseinkuti2020@gmail.com', password: 'admin-pass-1' } });
  const reps = await call('GET', '/api/admin/reports', { cookie: admin.cookie });
  check('admin sees report', reps.status === 200 && reps.json.reports.length === 1);

  // delete letter kills link; delete account works
  check('A deletes letter', (await call('DELETE', `/api/letters/${lid}`, { cookie: A.cookie })).status === 200);
  check('link dead after delete', (await call('GET', `/api/open/${token}`)).status === 404);
  check('B deletes account', (await call('POST', '/api/auth/delete-account', { cookie: B.cookie, body: { confirm: 'DELETE' } })).status === 200);
  check('B cannot log in after delete',
    (await call('POST', '/api/auth/login', { body: { email: 'b@test.dev', password: 'password-b1' } })).status === 401);

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
