// Admin accounts list: admin-only, name/email/joined/counts, no content/secrets.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-accounts-');
process.env.SESSION_SECRET = 'test-secret-accounts';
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
async function call(method, path, { cookie, body } = {}) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json',
    ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const json = await r.json().catch(() => ({}));
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const ui = fs.readFileSync(__dirname + '/../public/app.js', 'utf8');
  check('signup has optional name field', ui.includes('Your name (optional)'));
  check('privacy discloses admin account visibility',
    ui.includes('Admin & support') && ui.includes('admin can see account details'));
  check('admin UI renders accounts list', ui.includes('Accounts (${accounts.length})') && ui.includes('(no name given)'));
  check('admin UI has Download CSV button', ui.includes('id="downloadAccountsCsv"') && ui.includes('>Download CSV</button>'));
  check('CSV columns are account fields + counts only',
    ui.includes("'Name','Email','Joined','Last active','Letters total','Letters published','Letters opened'") &&
    ui.includes('a.name || \'\', a.email, iso(a.joinedAt), iso(a.lastActiveAt)'));
  check('CSV escaping + formula guard + dated filename',
    ui.includes('s.replace(/"/g, \'""\')') && ui.includes('spreadsheet formula guard') &&
    ui.includes('letters-accounts-${stamp}.csv') && ui.includes('text/csv;charset=utf-8'));

  const anon = await call('GET', '/api/admin/accounts');
  check('anon accounts blocked 403', anon.status === 403);

  const named = await call('POST', '/api/auth/signup',
    { body: { email: 'amara@test.dev', password: 'password-a1', name: '  Amara   O. ' } });
  check('signup stores trimmed display name', named.json.name === 'Amara O.');
  const unnamed = await call('POST', '/api/auth/signup',
    { body: { email: 'bola@test.dev', password: 'password-b1' } });
  check('signup without name ok', unnamed.status === 200 && unnamed.json.name === null);

  const userView = await call('GET', '/api/admin/accounts', { cookie: named.cookie });
  check('non-admin accounts blocked 403', userView.status === 403);

  // named user: one draft + one published-and-opened letter (secret body)
  await call('POST', '/api/letters', { cookie: named.cookie,
    body: { recipient: 'SecretRecipient', greeting: 'Dear', body: 'secret draft body', signature: 'A' } });
  const pub = await call('POST', '/api/letters', { cookie: named.cookie,
    body: { recipient: 'SecretRecipient', greeting: 'Dear', body: 'secret published body', signature: 'A' } });
  const published = await call('POST', `/api/letters/${pub.json.letter.id}/publish`, { cookie: named.cookie });
  await call('POST', `/api/open/${published.json.token}`, { body: { name: 'SecretRecipient' } });
  // login refreshes lastActiveAt
  await call('POST', '/api/auth/login', { body: { email: 'amara@test.dev', password: 'password-a1' } });

  const admin = await call('POST', '/api/auth/signup',
    { body: { email: 'admin@test.dev', password: 'password-admin', name: 'Admin' } });
  const res = await call('GET', '/api/admin/accounts', { cookie: admin.cookie });
  check('admin accounts 200', res.status === 200);
  const accounts = res.json.accounts || [];
  check('all 3 accounts listed', accounts.length === 3);
  const a = accounts.find(x => x.email === 'amara@test.dev') || {};
  check('named account shows name', a.name === 'Amara O.');
  check('joined + last active present', !!a.joinedAt && !!a.lastActiveAt && a.lastActiveAt >= a.joinedAt);
  check('letter counts correct', a.letters === 2 && a.published === 1 && a.opened === 1);
  const b = accounts.find(x => x.email === 'bola@test.dev') || {};
  check('unnamed account name is null (UI shows email prefix)', b.name === null && b.letters === 0);
  const raw = JSON.stringify(res.json);
  check('no letter content/recipient/password/hash in payload',
    !raw.includes('secret') && !raw.includes('SecretRecipient') && !raw.includes('1234') &&
    !raw.includes('passHash') && !raw.includes('scrypt') && !raw.includes('pinHash'));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
