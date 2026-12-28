// Three-account audit of username/search/inbox points 1-6.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-audit-');
process.env.SESSION_SECRET = 'test-secret';
delete process.env.BLOB_READ_WRITE_TOKEN;
delete process.env.SUPABASE_URL; delete process.env.SUPABASE_SERVICE_ROLE_KEY;
delete process.env.SUPABASE_ANON_KEY; delete process.env.LETTERS_STORE_SECRET;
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
async function call(method, p, { cookie, body } = {}) {
  const r = await fetch(base + p, { method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const text = await r.text(); let json; try { json = JSON.parse(text); } catch { json = { raw: text }; }
  return { status: r.status, json, text, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
const PNG = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==';
const dataFile = (...parts) => path.join(process.env.LETTERS_DATA_DIR, ...parts);
const readJSON = f => JSON.parse(fs.readFileSync(f, 'utf8'));
const writeJSON = (f, o) => { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(o)); };

(async () => {
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;
  const A = await call('POST', '/api/auth/signup', { body: { email: 'a@audit.dev', password: 'password-a1', name: 'Amina A' } });
  const B = await call('POST', '/api/auth/signup', { body: { email: 'b@audit.dev', password: 'password-b1', name: 'Bello B' } });
  const C = await call('POST', '/api/auth/signup', { body: { email: 'c@audit.dev', password: 'password-c1', name: 'Chidi C' } });

  // 1. simultaneous claim: exactly one wins
  const [claimA, claimB] = await Promise.all([
    call('POST', '/api/profile/username', { cookie: A.cookie, body: { username: 'shared.name' } }),
    call('POST', '/api/profile/username', { cookie: B.cookie, body: { username: 'shared.name' } })]);
  check('1 simultaneous claim exactly one wins',
    [claimA.status, claimB.status].sort().join() === '200,409');
  const winner = claimA.status === 200 ? A : B, loser = claimA.status === 200 ? B : A;
  await call('POST', '/api/profile/username', { cookie: loser.cookie, body: { username: 'loser.name' } });
  await call('POST', '/api/profile/username', { cookie: C.cookie, body: { username: 'chidi.name' } });
  // rename to taken fails, old kept
  const badRename = await call('POST', '/api/profile/username',
    { cookie: winner.cookie, body: { username: 'chidi.name' } });
  const winnerProf = await call('GET', '/api/profile/me', { cookie: winner.cookie });
  check('1 failed rename keeps old name', badRename.status === 409 &&
    winnerProf.json.profile.username === 'shared.name');

  // 2. released hold: rename away, other cannot claim, owner reclaims,
  //    after 30 days (backdated) another can claim
  await call('POST', '/api/profile/username', { cookie: winner.cookie, body: { username: 'winner.new' } });
  const holdClaim = await call('POST', '/api/profile/username',
    { cookie: loser.cookie, body: { username: 'shared.name' } });
  check('2 released name held from others', holdClaim.status === 409);
  const reclaim = await call('POST', '/api/profile/username',
    { cookie: winner.cookie, body: { username: 'shared.name' } });
  check('2 previous owner reclaims within hold', reclaim.status === 200);
  await call('POST', '/api/profile/username', { cookie: winner.cookie, body: { username: 'winner.new' } });
  const holdFile = dataFile('released-usernames', 'shared.name.json');
  const hold = readJSON(holdFile); hold.holdUntil = Date.now() - 1000; writeJSON(holdFile, hold);
  // loser currently has loser.name; claiming shared.name releases loser.name
  const afterHold = await call('POST', '/api/profile/username',
    { cookie: loser.cookie, body: { username: 'shared.name' } });
  check('2 name claimable after 30-day hold', afterHold.status === 200);
  // restore friendly names: winner=winner.new, loser=shared.name, C=chidi.name

  // 3. search: 2+ chars, literal, private hidden, max 10, no uid
  for (let i = 0; i < 16; i++) {
    const name = 'matchuser' + String(i).padStart(2, '0');
    const uid = 'fakeuid' + i;
    writeJSON(dataFile('usernames', name + '.json'), { username: name, uid, claimedAt: Date.now() });
    writeJSON(dataFile('profiles', uid + '.json'), { uid, username: name, displayName: 'Match ' + i,
      bio: '', visibility: i < 6 ? 'private' : 'public', allowDirectLetters: true,
      allowAnonymousDirectLetters: true, directFrom: 'everyone' });
  }
  writeJSON(dataFile('usernames', 'a.a.json'), { username: 'a.a', uid: 'fakeuidx', claimedAt: Date.now() });
  writeJSON(dataFile('profiles', 'fakeuidx.json'), { uid: 'fakeuidx', username: 'a.a', displayName: 'Dot',
    bio: '', visibility: 'public', allowDirectLetters: true, allowAnonymousDirectLetters: true, directFrom: 'everyone' });
  writeJSON(dataFile('usernames', 'axa.json'), { username: 'axa', uid: 'fakeuidy', claimedAt: Date.now() });
  writeJSON(dataFile('profiles', 'fakeuidy.json'), { uid: 'fakeuidy', username: 'axa', displayName: 'Ex',
    bio: '', visibility: 'public', allowDirectLetters: true, allowAnonymousDirectLetters: true, directFrom: 'everyone' });
  const oneChar = await call('GET', '/api/users/search?q=m', { cookie: C.cookie });
  const literal = await call('GET', '/api/users/search?q=' + encodeURIComponent('a.a'), { cookie: C.cookie });
  const many = await call('GET', '/api/users/search?q=matchuser', { cookie: C.cookie });
  check('3 search requires 2+ chars', oneChar.json.users.length === 0);
  check('3 search literal match', literal.json.users.length === 1 && literal.json.users[0].username === 'a.a');
  check('3 search private hidden, max 10, no uid', many.json.users.length === 10 &&
    many.json.users.every(u => u.visibility === 'public') &&
    !JSON.stringify(many.json).includes('fakeuid') && !('uid' in many.json.users[0]));

  // 5. anonymous sanitized copy (before limit tests; counts toward limits)
  const letter = (await call('POST', '/api/letters', { cookie: B.cookie, body: {
    recipient: 'Amina', greeting: 'Dear Amina,', body: 'ANON BODY',
    signature: '— Bello SecretSign', senderName: 'Bello SecretName' } })).json.letter;
  await call('POST', `/api/letters/${letter.id}/photos`,
    { cookie: B.cookie, body: { data: PNG, caption: 'cap', note: 'note' } });
  const lf = dataFile('letters', letter.id + '.json');
  const lrec = readJSON(lf); lrec.business = { name: 'SecretBiz Ltd' }; writeJSON(lf, lrec);
  const origPhotoPath = lrec.photos[0].path, origPhotoId = lrec.photos[0].id;
  const pub = await call('POST', `/api/letters/${letter.id}/publish`, { cookie: B.cookie, body: {} });
  const targetName = winner === A ? 'winner.new' : 'shared.name'; // A's current username
  const anonSend = await call('POST', `/api/letters/${letter.id}/send-direct`,
    { cookie: B.cookie, body: { username: targetName, anonymous: true, senderId: 'forged', fromUid: 'forged' } });
  check('5 anonymous sent, no share token in response', anonSend.status === 200 && !anonSend.json.token);
  const inboxA = await call('GET', '/api/direct-inbox', { cookie: A.cookie });
  const item = inboxA.json.items.find(i => i.anonymous);
  // simulate an old anonymous item with preview text stored
  const aUid = readJSON(dataFile('usernames', targetName + '.json')).uid;
  const itemFile = dataFile('inbox', aUid, item.id + '.json');
  const itemRec = readJSON(itemFile); itemRec.preview = 'SECRET PREVIEW'; writeJSON(itemFile, itemRec);
  const inboxA2 = await call('GET', '/api/direct-inbox', { cookie: A.cookie });
  const notifA = await call('GET', '/api/notifications', { cookie: A.cookie });
  await call('POST', `/api/direct-inbox/${item.id}/action`, { cookie: A.cookie, body: { action: 'accept' } });
  // simulate old copy fields that must be stripped at read time
  const copyFile = dataFile('letters', itemRec.letterId + '.json');
  const copy = readJSON(copyFile);
  copy.signature = '— Bello SecretSign'; copy.senderName = 'Bello SecretName';
  copy.business = { name: 'SecretBiz Ltd' }; writeJSON(copyFile, copy);
  const opened = await call('POST', `/api/direct-inbox/${item.id}/open`, { cookie: A.cookie, body: {} });
  const recipientView = JSON.stringify({ inbox: inboxA2.json, notif: notifA.json, opened: opened.json });
  check('5 anonymous recipient view has no sender identity/preview/original ids',
    opened.json.letter.body === 'ANON BODY' && opened.json.letter.signature === '' &&
    opened.json.letter.senderName === null && opened.json.letter.business === null &&
    !recipientView.includes('SecretSign') && !recipientView.includes('SecretName') &&
    !recipientView.includes('SecretBiz') && !recipientView.includes('SECRET PREVIEW') &&
    !recipientView.includes(letter.id) && !recipientView.includes(origPhotoId) &&
    !recipientView.includes(origPhotoPath) && copy.id !== letter.id &&
    copy.photos[0].path !== origPhotoPath);
  const copyPublish = await call('POST', `/api/letters/${copy.id}/publish`, { cookie: B.cookie, body: {} });
  check('5 anonymous copy can never get share link', copyPublish.status === 403);
  const linkOpen = await call('POST', `/api/open/${pub.json.token}`, { body: { name: 'Amina' } });
  check('existing share link still opens', linkOpen.status === 200 && linkOpen.json.body === 'ANON BODY');

  // 4. forged sender / not own letter
  const forged = await call('POST', `/api/letters/${letter.id}/send-direct`,
    { cookie: C.cookie, body: { username: targetName, senderId: 'x', fromUid: 'x' } });
  check('4 cannot send another user letter', forged.status === 404);

  // 6. blocked vs direct-off identical (B is sender; A blocks B, C direct-off)
  await call('POST', '/api/profile', { cookie: C.cookie, body: { allowDirectLetters: false } });
  const directOff = await call('POST', `/api/letters/${letter.id}/send-direct`,
    { cookie: B.cookie, body: { username: 'chidi.name' } });
  const namedItem = inboxA2.json.items[0];
  // block B via the anonymous item action (already accepted; block still works)
  await call('POST', `/api/direct-inbox/${item.id}/action`, { cookie: A.cookie, body: { action: 'block' } });
  const blockedRes = await call('POST', `/api/letters/${letter.id}/send-direct`,
    { cookie: B.cookie, body: { username: targetName, anonymous: true } });
  check('6 blocked response identical to direct-off',
    blockedRes.status === directOff.status && blockedRes.text === directOff.text);
  // unblock for limit tests
  const blocks = await call('GET', '/api/blocks', { cookie: A.cookie });
  await call('POST', '/api/blocks/unblock', { cookie: A.cookie, body: { id: blocks.json.blocks[0].id } });
  await call('POST', '/api/profile', { cookie: C.cookie, body: { allowDirectLetters: true } });

  // 4. parallel limits: B already sent 1 to A today. 14 more parallel to A
  //    -> exactly 9 succeed (10/day/recipient). Then parallel to 5 other
  //    recipients x10 -> total cap 50 means exactly 40 more succeed.
  const batch1 = await Promise.all(Array.from({ length: 14 }, () =>
    call('POST', `/api/letters/${letter.id}/send-direct`,
      { cookie: B.cookie, body: { username: targetName } })));
  const ok1 = batch1.filter(r => r.status === 200).length;
  check('4 parallel per-recipient cap 10/day exact', ok1 === 9 &&
    batch1.filter(r => r.status === 429).length === 5);
  const others = ['chidi.name', 'matchuser06', 'matchuser07', 'matchuser08', 'matchuser09'];
  // matchuser recipients are fake profiles with direct allowed; inbox writes still land
  const batch2 = await Promise.all(others.flatMap(name =>
    Array.from({ length: 10 }, () =>
      call('POST', `/api/letters/${letter.id}/send-direct`,
        { cookie: B.cookie, body: { username: name } }))));
  const ok2 = batch2.filter(r => r.status === 200).length;
  check('4 parallel total cap 50/day exact', ok2 === 40 &&
    batch2.filter(r => r.status === 429).length === 10);

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
