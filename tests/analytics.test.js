// Analytics counter: aggregate visits, admin-only stats, no personal fields.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-analytics-');
process.env.SESSION_SECRET = 'test-secret-analytics';
process.env.ADMIN_EMAIL = 'admin@test.dev';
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
async function call(method, path, { cookie, body, ua } = {}) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
    ...(cookie ? { Cookie: cookie } : {}), ...(ua ? { 'User-Agent': ua } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const html = fs.readFileSync(__dirname + '/../public/index.html', 'utf8');
  check('Vercel analytics script in page', html.includes('/_vercel/insights/script.js') && html.includes('/analytics.js'));
  const ui = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
  check('privacy mentions analytics', ui.includes('Vercel Web Analytics') && ui.includes('daily visit total'));

  const anon = await call('GET', '/api/admin/stats');
  check('anon stats blocked 403', anon.status === 403);

  const v1 = await call('POST', '/api/visit');
  const v2 = await call('POST', '/api/visit');
  check('visits counted', v1.json.counted === true && v2.json.counted === true);
  const bot = await call('POST', '/api/visit', { ua: 'Googlebot/2.1' });
  check('bot visit not counted', bot.json.counted === false);

  const user = await call('POST', '/api/auth/signup', { body: { email: 'user@test.dev', password: 'password-u1' } });
  const userStats = await call('GET', '/api/admin/stats', { cookie: user.cookie });
  check('non-admin stats blocked 403', userStats.status === 403);
  const draft = await call('POST', '/api/letters', { cookie: user.cookie,
    body: { recipient: 'Amara', greeting: 'Dear', body: 'secret body', signature: 'H' } });
  const pub = await call('POST', '/api/letters', { cookie: user.cookie,
    body: { recipient: 'Bola', greeting: 'Dear', body: 'another secret', signature: 'H' } });
  const published = await call('POST', `/api/letters/${pub.json.letter.id}/publish`, { cookie: user.cookie });
  await call('POST', `/api/open/${published.json.token}`, { body: { name: 'Bola' } });

  const admin = await call('POST', '/api/auth/signup', { body: { email: 'admin@test.dev', password: 'password-a1' } });
  const s = await call('GET', '/api/admin/stats', { cookie: admin.cookie });
  check('admin stats 200', s.status === 200);
  const st = s.json.stats || {};
  check('visits total = 2 (bot excluded)', st.visits === 2 && st.visitsToday === 2);
  check('users = 2', st.users === 2);
  check('letters draft/opened split', st.letters === 2 && st.draft === 1 && st.opened === 1 && st.published === 0);
  check('reports = 0', st.reports === 0);
  const raw = JSON.stringify(s.json);
  check('no personal content in stats', !raw.includes('@test.dev') && !raw.includes('secret') && !raw.includes('Amara'));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
