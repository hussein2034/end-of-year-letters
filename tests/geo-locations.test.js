// Aggregate locations: Vercel geo headers counted only, admin-gated,
// never IP / lat-lng / email stored or shown with location.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-geo-');
process.env.SESSION_SECRET = 'geo-test-secret';
process.env.ADMIN_EMAIL = 'admin@test.dev';
delete process.env.BLOB_READ_WRITE_TOKEN;
const http = require('http'); const fs = require('fs'); const path = require('path');
const handler = require('../api/app');
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) + (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base, pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); c ? pass++ : fail++; };
async function call(method, p, { cookie, body, geo } = {}) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json',
    ...(cookie ? { Cookie: cookie } : {}), ...(geo || {}) },
    body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const NG = { 'x-vercel-ip-country': 'NG', 'x-vercel-ip-country-region': 'Kwara',
  'x-vercel-ip-city': 'Ilorin', 'x-vercel-ip-latitude': '8.4799',
  'x-vercel-ip-longitude': '4.5418', 'x-forwarded-for': '203.0.113.77' };
const GH = { 'x-vercel-ip-country': 'GH', 'x-vercel-ip-country-region': 'Greater%20Accra',
  'x-vercel-ip-city': 'Accra', 'x-forwarded-for': '198.51.100.9' };
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  const anon = await call('GET', '/api/admin/stats');
  check('anon locations blocked 403', anon.status === 403 && !JSON.stringify(anon.json).includes('locations'));

  await call('POST', '/api/visit', { geo: NG });
  await call('POST', '/api/visit', { geo: NG });
  await call('POST', '/api/visit', { geo: GH });
  await call('POST', '/api/visit', {}); // no geo headers -> Unknown
  const user = await call('POST', '/api/auth/signup',
    { body: { email: 'user@test.dev', password: 'password-u1' }, geo: NG });
  check('signup works with geo headers', user.status === 200);
  const userStats = await call('GET', '/api/admin/stats', { cookie: user.cookie });
  check('non-admin locations blocked 403', userStats.status === 403);

  const admin = await call('POST', '/api/auth/signup',
    { body: { email: 'admin@test.dev', password: 'password-a1' }, geo: GH });
  const s = await call('GET', '/api/admin/stats', { cookie: admin.cookie });
  const loc = (s.json.stats || {}).locations || {};
  check('admin locations present', s.status === 200 && !!loc.visitors && !!loc.accounts);
  check('visitor total 4', loc.visitors.total === 4);
  check('visitor top country NG=2 first', loc.visitors.countries[0].name === 'NG' && loc.visitors.countries[0].count === 2);
  check('visitor city Ilorin, NG=2', loc.visitors.cities.some(c => c.name === 'Ilorin, NG' && c.count === 2));
  check('visitor city decoded Accra, GH', loc.visitors.cities.some(c => c.name === 'Accra, GH'));
  check('visitor region decoded', loc.visitors.regions.some(c => c.name === 'Greater Accra, GH'));
  check('unknown counted, not dropped', loc.visitors.countries.some(c => c.name === 'Unknown' && c.count === 1));
  check('account total 2 (user+admin signups)', loc.accounts.total === 2);
  check('account countries NG+GH', loc.accounts.countries.length === 2);
  check('since timestamp set', typeof loc.visitors.since === 'number' && loc.visitors.since > 0);

  const raw = JSON.stringify(s.json);
  check('no IP/lat/lng in admin stats', !raw.includes('203.0.113') && !raw.includes('198.51.100') &&
    !raw.includes('8.4799') && !raw.includes('4.5418'));
  check('no email tied in stats payload', !raw.includes('@test.dev'));

  // Stored geo docs contain counts only — no IP, coords, email, user id.
  const geoDir = path.join(process.env.LETTERS_DATA_DIR, 'stats', 'geo');
  const stored = fs.readdirSync(geoDir).map(f => fs.readFileSync(path.join(geoDir, f), 'utf8')).join('');
  check('geo docs stored', stored.length > 0);
  check('stored geo has no IP/coords/email', !stored.includes('203.0.113') && !stored.includes('8.4799') &&
    !stored.includes('@test.dev') && !/latitude|longitude|"ip"/i.test(stored));
  // User record itself carries no location.
  const usersDir = path.join(process.env.LETTERS_DATA_DIR, 'users');
  const users = fs.readdirSync(usersDir).map(f => fs.readFileSync(path.join(usersDir, f), 'utf8')).join('');
  check('user records have no location fields', !/Ilorin|Accra|country|city/i.test(users));

  const ui = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
  check('privacy explains aggregate locations', ui.includes('Analytics & locations') &&
    ui.includes('IP address and precise location are never stored'));
  check('admin UI labels since/no-backfill', ui.includes('cannot be backfilled'));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
