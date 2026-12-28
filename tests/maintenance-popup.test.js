// Graceful errors (no popups): maintenance/storage errors are 503 inline, never
// "letter not found"; only a healthy lookup miss is LETTER_NOT_FOUND.
const fs = require('fs');
process.env.LETTERS_DATA_DIR = fs.mkdtempSync(require('os').tmpdir() + '/letters-maint-');
process.env.SESSION_SECRET = 'test-secret';
delete process.env.MAINTENANCE_MODE; delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY;
delete process.env.LETTERS_STORE_SECRET; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
const http = require('http');
const handler = require('../api/app');
const server = http.createServer((req, res) => { const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) +
    (u.search ? '&' + u.search.slice(1) : ''); handler(req, res); });
let base, pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); c ? pass++ : fail++; };
async function call(m, path, { cookie, body } = {}) {
  const r = await fetch(base + path, { method: m,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  return { status: r.status, json: j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
(async () => {
  await new Promise(r => server.listen(0, r)); base = `http://127.0.0.1:${server.address().port}`;
  const A = await call('POST', '/api/auth/signup', { body: { email: 'maint@test.dev', password: 'password-1' } });
  const c = await call('POST', '/api/letters', { cookie: A.cookie,
    body: { recipient: 'Amara', greeting: 'Dear Amara,', body: 'Hello', signature: '— H' } });
  const p = await call('POST', `/api/letters/${c.json.letter.id}/publish`, { cookie: A.cookie });
  const token = p.json.token;

  // Healthy: real letter opens, unknown token is the only not-found.
  check('healthy letter sealed 200', (await call('GET', '/api/open/' + token)).status === 200);
  const bad = await call('GET', '/api/open/' + 'A'.repeat(43));
  check('healthy unknown token 404 LETTER_NOT_FOUND',
    bad.status === 404 && bad.json.code === 'LETTER_NOT_FOUND');

  // Maintenance mode: recipient + creator get 503 maintenance, not 404.
  process.env.MAINTENANCE_MODE = '1';
  const st = await call('GET', '/api/status');
  check('status reports maintenance', st.status === 200 && st.json.maintenance === true);
  const mOpen = await call('GET', '/api/open/' + token);
  check('maintenance recipient 503 inline code, not not-found',
    mOpen.status === 503 && mOpen.json.code === 'maintenance' && /letters are safe/.test(mOpen.json.error));
  const mPost = await call('POST', '/api/open/' + token, { body: { name: 'Amara' } });
  check('maintenance unlock submit 503', mPost.status === 503 && mPost.json.code === 'maintenance');
  const mCreator = await call('GET', '/api/letters', { cookie: A.cookie });
  check('maintenance creator 503', mCreator.status === 503 && mCreator.json.code === 'maintenance');
  delete process.env.MAINTENANCE_MODE;

  // Storage failure (Supabase RPC endpoint down): 503 STORAGE_UNAVAILABLE.
  const dead = http.createServer((req, res) => { res.writeHead(500); res.end('down'); });
  await new Promise(r => dead.listen(0, r));
  process.env.SUPABASE_URL = `http://127.0.0.1:${dead.address().port}`;
  process.env.SUPABASE_ANON_KEY = 'test-anon'; process.env.LETTERS_STORE_SECRET = 'test-store-secret';
  const sOpen = await call('GET', '/api/open/' + token);
  check('storage error recipient 503 STORAGE_UNAVAILABLE, never not-found',
    sOpen.status === 503 && sOpen.json.code === 'STORAGE_UNAVAILABLE' &&
    !/could not find|not found/i.test(sOpen.json.error));
  const sCreator = await call('GET', '/api/letters', { cookie: A.cookie });
  check('storage error creator 503', sCreator.status === 503 && sCreator.json.code === 'STORAGE_UNAVAILABLE');
  delete process.env.SUPABASE_URL; delete process.env.SUPABASE_ANON_KEY;
  delete process.env.LETTERS_STORE_SECRET; dead.close();

  // Recovered: same link works again (letter was never missing).
  check('after recovery link opens again', (await call('GET', '/api/open/' + token)).status === 200);

  // Frontend: no maintenance/old-link popups, graceful inline errors only.
  const app = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
  const css = fs.readFileSync(__dirname + '/../public/styles.css', 'utf8');
  check('maintenance popup completely removed',
    !/showMaintenancePopup|maintenance-overlay|maintenance-modal|Under maintenance|maintenance_preview/.test(app) &&
    !/maintenance/.test(css));
  check('old-link popup completely removed',
    !/showOldLinkPopup/.test(app) && /This link no longer works/.test(app));
  check('inline error banner with retry + dismiss',
    /function showInlineError/.test(app) && /inline-error/.test(app) &&
    /Try again/.test(app) && /data-dismiss/.test(app) && /\.inline-error\{/.test(css));
  check('sealed envelope shell + submit blocked until lookup',
    /recipientShell\(\)/.test(app) && /id="open" disabled/.test(app));
  check('unavailable detection covers 500/503/network',
    /e\.status >= 500/.test(app) && /'NETWORK'/.test(app) && /STORAGE_UNAVAILABLE/.test(app));
  check('not-found only after healthy lookup',
    /Only a healthy lookup/.test(app) && /isUnavailable\(e\)/.test(app));
  check('creator routes covered via central api() inline error',
    /showInlineError\(retry \|\|/.test(app));

  check('migrate-blob unauthorized 403',
    (await call('POST', '/api/admin/migrate-blob', { body: { dryRun: true } })).status === 403);
  const apiSrc = fs.readFileSync(__dirname + '/../api/app.js', 'utf8');
  check('old-letter fallback 503 inline code, on-demand migration, no popup copy',
    /OLD_LETTER_UNAVAILABLE/.test(apiSrc) && /migratePaths/.test(apiSrc) &&
    /This link no longer works/.test(app) && !/Under maintenance/.test(apiSrc));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
