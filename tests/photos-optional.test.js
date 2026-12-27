// Photos are optional: publish + recipient unlock with 0, 1 and 5 photos; 6th rejected.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-photos-');
process.env.SESSION_SECRET = 'test-secret-photos';
delete process.env.BLOB_READ_WRITE_TOKEN;
const http = require('http'); const fs = require('fs');
const handler = require('../api/app');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) + (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base, pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); c ? pass++ : fail++; };
async function call(method, path, { cookie, body } = {}) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const ui = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
  check('UI says photos optional + skip', ui.includes('Photos are optional') && ui.includes('Skip photos'));
  const A = await call('POST', '/api/auth/signup', { body: { email: 'photos@test.dev', password: 'password-p1' } });
  for (const count of [0, 1, 5]) {
    const created = await call('POST', '/api/letters', { cookie: A.cookie, body: {
      recipient: 'Amara', greeting: 'Dear Amara,', body: `Letter with ${count} photos`, signature: '— H.' } });
    const lid = created.json.letter.id;
    let last;
    for (let i = 0; i < count; i++)
      last = await call('POST', `/api/letters/${lid}/photos`, { cookie: A.cookie, body: { data: PNG, caption: 'c' + i, note: 'n' + i } });
    if (count) check(`${count} photo(s) uploaded`, last.status === 200 && last.json.letter.photos.length === count);
    if (count === 5) {
      const sixth = await call('POST', `/api/letters/${lid}/photos`, { cookie: A.cookie, body: { data: PNG } });
      check('6th photo rejected', sixth.status === 400);
    }
    const pub = await call('POST', `/api/letters/${lid}/publish`, { cookie: A.cookie });
    check(`publish with ${count} photos`, pub.status === 200 && !!pub.json.token);
    const open = await call('POST', `/api/open/${pub.json.token}`, { body: { name: ' amara ' } });
    check(`recipient opens ${count}-photo letter`, open.status === 200 && open.json.photos.length === count
      && open.json.body === `Letter with ${count} photos`);
  }
  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
