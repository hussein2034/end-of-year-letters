// Username/profile/search, direct+anonymous inbox, 24h picture erase.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-plus-');
process.env.SESSION_SECRET = 'test-secret';
process.env.CRON_SECRET = 'cron-test';
delete process.env.BLOB_READ_WRITE_TOKEN;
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
async function call(method, p, { cookie, body, headers } = {}) {
  const r = await fetch(base + p, { method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}), ...(headers || {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: r.status, json, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
const editLetterFile = (lid, fn) => {
  const f = path.join(process.env.LETTERS_DATA_DIR, 'letters', lid + '.json');
  const l = JSON.parse(fs.readFileSync(f, 'utf8')); fn(l);
  fs.writeFileSync(f, JSON.stringify(l)); return l;
};
(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const A = await call('POST', '/api/auth/signup', { body: { email: 'a@plus.dev', password: 'password-a1', name: 'Amara A' } });
  const B = await call('POST', '/api/auth/signup', { body: { email: 'b@plus.dev', password: 'password-b1', name: 'Bello B' } });
  check('claim username', (await call('POST', '/api/profile/username',
    { cookie: A.cookie, body: { username: '@Amara.Writes' } })).json.username === 'amara.writes');
  check('taken username 409', (await call('POST', '/api/profile/username',
    { cookie: B.cookie, body: { username: 'amara.writes' } })).status === 409);
  check('reserved rejected', (await call('POST', '/api/profile/username',
    { cookie: B.cookie, body: { username: 'admin' } })).status === 400);
  await call('POST', '/api/profile/username', { cookie: B.cookie, body: { username: 'bello' } });
  const search = await call('GET', '/api/users/search?q=amara', { cookie: B.cookie });
  check('search finds public profile, no email', search.json.users.length === 1 &&
    search.json.users[0].username === 'amara.writes' && !JSON.stringify(search.json).includes('@plus.dev'));
  await call('POST', '/api/profile', { cookie: A.cookie, body: { visibility: 'private' } });
  check('private hidden from search',
    (await call('GET', '/api/users/search?q=amara', { cookie: B.cookie })).json.users.length === 0);
  await call('POST', '/api/profile', { cookie: A.cookie, body: { visibility: 'public' } });

  const created = await call('POST', '/api/letters', { cookie: B.cookie, body: {
    recipient: 'Amara', greeting: 'Dear Amara,', body: 'DIRECT SECRET', signature: '— a friend' } });
  const lid = created.json.letter.id;
  await call('POST', `/api/letters/${lid}/photos`, { cookie: B.cookie, body: { data: PNG, caption: 'Us', note: 'side note' } });
  const anon = await call('POST', `/api/letters/${lid}/send-direct`,
    { cookie: B.cookie, body: { username: 'amara.writes', anonymous: true } });
  check('anonymous direct sent', anon.status === 200 && anon.json.anonymous === true);
  check('owner view hides recipient uid', !JSON.stringify(anon.json).includes('"uid"'));
  const inboxA = await call('GET', '/api/direct-inbox', { cookie: A.cookie });
  const item = inboxA.json.items[0];
  check('inbox anonymous hides sender', item.anonymous && item.fromUsername === null &&
    item.fromDisplayName === 'Anonymous' && !JSON.stringify(inboxA.json).includes('bello'));
  const notif = await call('GET', '/api/notifications', { cookie: A.cookie });
  check('notification anonymous', notif.json.notifications[0].text === 'Anonymous sent you a letter' &&
    notif.json.unread === 1);
  const pending = await call('POST', `/api/direct-inbox/${item.id}/open`, { cookie: A.cookie, body: {} });
  check('pending hides content', pending.json.state === 'pending' &&
    !JSON.stringify(pending.json).includes('DIRECT SECRET'));
  await call('POST', `/api/direct-inbox/${item.id}/action`, { cookie: A.cookie, body: { action: 'accept' } });
  const opened = await call('POST', `/api/direct-inbox/${item.id}/open`, { cookie: A.cookie, body: {} });
  check('accepted opens + photo available + expiry ~24h', opened.json.letter.body === 'DIRECT SECRET' &&
    opened.json.letter.photoState === 'available' && opened.json.letter.photos[0].url.includes('sig=') &&
    Math.abs(opened.json.letter.photosExpireAt - Date.now() - 24 * 3600e3) < 60000);
  const photoUrl = opened.json.letter.photos[0].url;
  check('photo serves before expiry', (await fetch(base + photoUrl)).status === 200);

  // simulate 24h passing on the anonymous copy: lazy erase, message stays
  const copyFile = fs.readdirSync(path.join(process.env.LETTERS_DATA_DIR, 'letters'))
    .map(f => JSON.parse(fs.readFileSync(path.join(process.env.LETTERS_DATA_DIR, 'letters', f), 'utf8')))
    .find(l => l.anonymousCopy);
  editLetterFile(copyFile.id, l => { l.photosExpireAt = Date.now() - 1000; });
  const after = await call('POST', `/api/direct-inbox/${item.id}/open`, { cookie: A.cookie, body: {} });
  check('after 24h pictures erased, message+note stay', after.json.letter.body === 'DIRECT SECRET' &&
    after.json.letter.photoState === 'erased' && after.json.letter.photos[0].url === null &&
    after.json.letter.photos[0].note === 'side note');
  check('old signed photo link dead', (await fetch(base + photoUrl)).status === 410);
  const ownerList = await call('GET', '/api/letters', { cookie: B.cookie });
  check('anonymous copy hidden from owner list, original photos untouched',
    ownerList.json.letters.every(l => l.id !== copyFile.id) &&
    ownerList.json.letters.find(l => l.id === lid).photos[0].path);

  // anonymous opt-out + block/report
  await call('POST', '/api/profile', { cookie: A.cookie, body: { allowAnonymousDirectLetters: false } });
  const l2 = (await call('POST', '/api/letters', { cookie: B.cookie,
    body: { recipient: 'Amara', body: 'second' } })).json.letter.id;
  check('anon opt-out enforced', (await call('POST', `/api/letters/${l2}/send-direct`,
    { cookie: B.cookie, body: { username: 'amara.writes', anonymous: true } })).json.code === 'ANON_OFF');
  check('named still works', (await call('POST', `/api/letters/${l2}/send-direct`,
    { cookie: B.cookie, body: { username: 'amara.writes' } })).status === 200);
  const item2 = (await call('GET', '/api/direct-inbox', { cookie: A.cookie })).json.items[0];
  check('named item shows sender', item2.fromUsername === 'bello');
  await call('POST', `/api/direct-inbox/${item2.id}/action`,
    { cookie: A.cookie, body: { action: 'report', reason: 'spam' } });
  const l3 = (await call('POST', '/api/letters', { cookie: B.cookie,
    body: { recipient: 'Amara', body: 'third' } })).json.letter.id;
  check('report blocks future direct (indistinguishable DIRECT_OFF)', (await call('POST', `/api/letters/${l3}/send-direct`,
    { cookie: B.cookie, body: { username: 'amara.writes' } })).json.code === 'DIRECT_OFF');
  const blocks = await call('GET', '/api/blocks', { cookie: A.cookie });
  check('blocks opaque id only', blocks.json.blocks.length === 1 && !('blockedUid' in blocks.json.blocks[0]));
  await call('POST', '/api/blocks/unblock', { cookie: A.cookie, body: { id: blocks.json.blocks[0].id } });
  check('unblock works', (await call('POST', `/api/letters/${l3}/send-direct`,
    { cookie: B.cookie, body: { username: 'amara.writes' } })).status === 200);

  // share link kept + existing opened letter clock starts on next open only
  const pub = await call('POST', `/api/letters/${l3}/publish`, { cookie: B.cookie, body: {} });
  check('share link still publishes', !!pub.json.token);
  editLetterFile(l3, l => { l.openedAt = Date.now() - 7 * 86400e3; delete l.photosExpireAt; });
  await call('POST', `/api/letters/${l3}/photos`, { cookie: B.cookie, body: { data: PNG, note: 'n' } });
  const linkOpen = await call('POST', `/api/open/${pub.json.token}`, { body: { name: 'Amara' } });
  check('existing letter: clock from first open after deploy, not retroactive',
    linkOpen.json.photoState === 'available' &&
    linkOpen.json.photosExpireAt > Date.now() + 23 * 3600e3);

  // cron cleanup auth + erase due
  check('cron forbidden without secret', (await call('GET', '/api/cron/cleanup-photos')).status === 403);
  editLetterFile(l3, l => { l.photosExpireAt = Date.now() - 1000; });
  const cron = await call('GET', '/api/cron/cleanup-photos',
    { headers: { Authorization: 'Bearer cron-test' } });
  check('cron erases due pictures', cron.status === 200 && cron.json.erasedPhotos >= 1);
  const linkAfter = await call('POST', `/api/open/${pub.json.token}`, { body: { name: 'Amara' } });
  check('message stays after cron erase', linkAfter.json.body === 'third' &&
    linkAfter.json.photoState === 'erased');

  // anonymous sends count toward 10/day per recipient (6th still allowed)
  const C = await call('POST', '/api/auth/signup', { body: { email: 'c@plus.dev', password: 'password-c1' } });
  await call('POST', '/api/profile', { cookie: A.cookie, body: { allowAnonymousDirectLetters: true } });
  let last;
  for (let i = 0; i < 6; i++) {
    const lx = (await call('POST', '/api/letters', { cookie: C.cookie,
      body: { recipient: 'Amara', body: 'anon ' + i } })).json.letter.id;
    last = await call('POST', `/api/letters/${lx}/send-direct`,
      { cookie: C.cookie, body: { username: 'amara.writes', anonymous: true } });
  }
  check('anon within 10/day/recipient allowed', last.status === 200);

  // regression: own registered username is findable, substring search,
  // and Save-profile (not only Claim) registers a username
  const selfSearch = await call('GET', '/api/users/search?q=%40AMARA.WRITES', { cookie: A.cookie });
  check('search own username finds self flagged', selfSearch.json.users.length === 1 &&
    selfSearch.json.users[0].isSelf === true);
  const subSearch = await call('GET', '/api/users/search?q=writes', { cookie: B.cookie });
  check('substring search finds registered user', subSearch.json.users.some(u => u.username === 'amara.writes'));
  const D = await call('POST', '/api/auth/signup', { body: { email: 'd@plus.dev', password: 'password-d1' } });
  const savedClaim = await call('POST', '/api/profile', { cookie: D.cookie,
    body: { username: '@dara.sends', displayName: 'Dara' } });
  check('save profile registers username', savedClaim.json.profile.username === 'dara.sends');
  const dSearch = await call('GET', '/api/users/search?q=dara.sends', { cookie: B.cookie });
  check('save-registered username searchable', dSearch.json.users.some(u => u.username === 'dara.sends'));

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
