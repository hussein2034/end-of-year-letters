// Permanent Admin summary index: backfill counts before/after, incremental
// updates, pagination, drift detection + rebuild, same data as before.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-admin-index-');
process.env.SESSION_SECRET = 'test-secret';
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
async function call(method, p, { cookie, body } = {}) {
  const r = await fetch(base + p, { method, headers: { 'Content-Type': 'application/json',
    ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const dataFile = rel => path.join(process.env.LETTERS_DATA_DIR, rel);

(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  // Seed data BEFORE index exists (backfill must capture it).
  const a = await call('POST', '/api/auth/signup', { body: { email: 'a@test.dev', password: 'password-a1', name: 'Ama' } });
  const b = await call('POST', '/api/auth/signup', { body: { email: 'b@test.dev', password: 'password-b1' } });
  await call('POST', '/api/visit');
  const draft = await call('POST', '/api/letters', { cookie: a.cookie,
    body: { recipient: 'Recip', greeting: 'Dear', body: 'secret draft', signature: 'A' } });
  const pubL = await call('POST', '/api/letters', { cookie: a.cookie,
    body: { recipient: 'Recip', greeting: 'Dear', body: 'secret published', signature: 'A' } });
  const published = await call('POST', `/api/letters/${pubL.json.letter.id}/publish`, { cookie: a.cookie });
  await call('POST', `/api/open/${published.json.token}`, { body: { name: 'Recip' } });
  await call('POST', `/api/open/${published.json.token}/report`, { body: { reason: 'spam check' } });
  const admin = await call('POST', '/api/auth/signup',
    { body: { email: 'admin@test.dev', password: 'password-admin', name: 'Admin' } });

  check('anon overview blocked 403', (await call('GET', '/api/admin/overview')).status === 403);
  check('non-admin overview blocked 403',
    (await call('GET', '/api/admin/overview', { cookie: a.cookie })).status === 403);

  // First Admin load = backfill, counts before (scan) vs after (index).
  const ov1 = await call('GET', '/api/admin/overview?pageSize=2&page=1', { cookie: admin.cookie });
  check('overview 200', ov1.status === 200);
  check('backfill counts before == after', ov1.json.index && ov1.json.index.countsMatch === true);
  check('before/after users=3 letters=2 opened=1 reports=1',
    ov1.json.index.before.users === 3 && ov1.json.index.after.users === 3 &&
    ov1.json.index.before.letters === 2 && ov1.json.index.after.letters === 2 &&
    ov1.json.index.before.opened === 1 && ov1.json.index.after.opened === 1 &&
    ov1.json.index.before.reports === 1 && ov1.json.index.after.reports === 1);
  check('stats same shape/values', ov1.json.stats.users === 3 && ov1.json.stats.letters === 2 &&
    ov1.json.stats.draft === 1 && ov1.json.stats.opened === 1 && ov1.json.stats.published === 0 &&
    ov1.json.stats.visits === 1 && ov1.json.stats.visitsToday === 1);
  check('pagination page1 of 3 accounts', ov1.json.accounts.length === 2 &&
    ov1.json.pagination.total === 3 && ov1.json.pagination.hasMore === true);
  const ov2 = await call('GET', '/api/admin/overview?pageSize=2&page=2', { cookie: admin.cookie });
  check('pagination page2 last account', ov2.json.accounts.length === 1 &&
    ov2.json.pagination.hasMore === false);
  const allRows = [...ov1.json.accounts, ...ov2.json.accounts];
  const rowA = allRows.find(x => x.email === 'a@test.dev') || {};
  check('account row counts', rowA.name === 'Ama' && rowA.letters === 2 &&
    rowA.published === 1 && rowA.opened === 1 && !!rowA.joinedAt);
  check('reports from index', ov1.json.reports.length === 1 && ov1.json.reports[0].reason === 'spam check');
  check('no letter content in overview', !JSON.stringify(ov1.json).includes('secret'));
  check('index files written', fs.existsSync(dataFile('admin-index/meta.json')) &&
    fs.existsSync(dataFile('admin-index/reports.json')));

  // Incremental updates after backfill (no rebuild needed).
  const c = await call('POST', '/api/auth/signup', { body: { email: 'c@test.dev', password: 'password-c1', name: 'Cee' } });
  const l3 = await call('POST', '/api/letters', { cookie: c.cookie,
    body: { recipient: 'Recip', greeting: 'Dear', body: 'third', signature: 'C' } });
  const p3 = await call('POST', `/api/letters/${l3.json.letter.id}/publish`, { cookie: c.cookie });
  await call('POST', '/api/visit');
  const ov3 = await call('GET', '/api/admin/overview?pageSize=500', { cookie: admin.cookie });
  check('incremental signup+letter+publish+visit',
    ov3.json.stats.users === 4 && ov3.json.stats.letters === 3 &&
    ov3.json.stats.published === 1 && ov3.json.stats.visits === 2 &&
    ov3.json.pagination.total === 4);
  const rowC = ov3.json.accounts.find(x => x.email === 'c@test.dev') || {};
  check('incremental row for new account', rowC.letters === 1 && rowC.published === 1 && rowC.opened === 0);
  check('no drift after incremental updates', (ov3.json.index.drift || []).length === 0 &&
    ov3.json.stale === false);

  // Open + revoke transitions.
  await call('POST', `/api/open/${p3.json.token}`, { body: { name: 'Recip' } });
  const ov4 = await call('GET', '/api/admin/overview?pageSize=500', { cookie: admin.cookie });
  check('incremental open moves published->opened',
    ov4.json.stats.opened === 2 && ov4.json.stats.published === 0);
  await call('POST', `/api/letters/${pubL.json.letter.id}/revoke-link`, { cookie: a.cookie });
  const ov5 = await call('GET', '/api/admin/overview?pageSize=500', { cookie: admin.cookie });
  const rowA5 = ov5.json.accounts.find(x => x.email === 'a@test.dev') || {};
  check('revoke decrements row published, opened bucket stays',
    rowA5.published === 0 && ov5.json.stats.opened === 2);

  // Delete letter + delete account.
  await call('DELETE', `/api/letters/${draft.json.letter.id}`, { cookie: a.cookie });
  const ov6 = await call('GET', '/api/admin/overview?pageSize=500', { cookie: admin.cookie });
  check('delete letter decrements totals', ov6.json.stats.letters === 2 && ov6.json.stats.draft === 0);
  await call('POST', '/api/auth/delete-account', { cookie: b.cookie, body: { confirm: 'DELETE' } });
  const ov7 = await call('GET', '/api/admin/overview?pageSize=500', { cookie: admin.cookie });
  check('delete account decrements users + row removed',
    ov7.json.stats.users === 3 && ov7.json.pagination.total === 3 &&
    !ov7.json.accounts.some(x => x.email === 'b@test.dev'));

  // Legacy endpoints read the same index.
  const acc = await call('GET', '/api/admin/accounts', { cookie: admin.cookie });
  check('admin/accounts from index', acc.json.accounts.length === 3);
  const st = await call('GET', '/api/admin/stats', { cookie: admin.cookie });
  check('admin/stats from index', st.json.stats.users === 3 && st.json.stats.letters === 2);
  const rp = await call('GET', '/api/admin/reports', { cookie: admin.cookie });
  check('admin/reports from index', rp.json.reports.length === 1);

  // Drift: simulate a lost increment by corrupting meta, then Refresh rebuilds.
  const metaPath = dataFile('admin-index/meta.json');
  const meta = JSON.parse(fs.readFileSync(metaPath, 'utf8'));
  meta.stats.users = 999; meta.builtAt = Date.now() - 10 * 60e3;
  fs.writeFileSync(metaPath, JSON.stringify(meta));
  const ovDrift = await call('GET', '/api/admin/overview', { cookie: admin.cookie });
  check('drift detected + stale for background rebuild',
    (ovDrift.json.index.drift || []).includes('users') && ovDrift.json.stale === true);
  const ovFixed = await call('GET', '/api/admin/overview?refresh=1&pageSize=500', { cookie: admin.cookie });
  check('refresh rebuild repairs drift, counts match',
    ovFixed.json.stats.users === 3 && ovFixed.json.index.countsMatch === true &&
    ovFixed.json.stale === false);

  // Existing data untouched: letters still open via original link flow data.
  const mine = await call('GET', '/api/letters', { cookie: a.cookie });
  check('existing letters preserved', mine.json.letters.length === 1);

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
