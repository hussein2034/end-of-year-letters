// Regression: publish -> edit correction -> republish. The already-shared
// link (and the new link) must serve the corrected text/style/photos, and a
// stale autosave/editor revision must never revert the correction.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-republish-');
process.env.SESSION_SECRET = 'test-secret';
delete process.env.BLOB_READ_WRITE_TOKEN; delete process.env.GEMINI_API_KEY;
const http = require('http');
const handler = require('../api/app');
const server = http.createServer((req, res) => { const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) + (u.search ? '&' + u.search.slice(1) : ''); handler(req, res); });
let base, pass = 0, fail = 0; const check = (n, c) => { console.log((c ? 'PASS ' : 'FAIL ') + n); c ? pass++ : fail++; };
async function call(m, path, { cookie, body } = {}) {
  const r = await fetch(base + path, { method: m, headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = { raw: t }; }
  return { status: r.status, json: j, cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
(async () => {
  await new Promise(r => server.listen(0, r)); base = `http://127.0.0.1:${server.address().port}`;
  const A = await call('POST', '/api/auth/signup', { body: { email: 'republish@test.dev', password: 'password-1' } });
  const c = await call('POST', '/api/letters', { cookie: A.cookie,
    body: { recipient: 'Amara', greeting: 'Dear Amara,', body: 'VERSION ONE', signature: '— H', openingStyle: 'wax' } });
  const lid = c.json.letter.id;
  const p1 = await call('POST', `/api/letters/${lid}/publish`, { cookie: A.cookie, body: { ...c.json.letter, baseRev: c.json.letter.rev || 0 } });
  check('first publish ok', p1.status === 200 && !!p1.json.token);
  const open1 = await call('POST', `/api/open/${p1.json.token}`, { body: { name: 'Amara' } });
  check('recipient sees version one', open1.json.body === 'VERSION ONE' && open1.json.openingStyle === 'wax');

  // Correction saved, then republished: same shared link must update.
  const staleRev = p1.json.letter.rev;
  const put = await call('PUT', `/api/letters/${lid}`, { cookie: A.cookie,
    body: { recipient: 'Amara', greeting: 'Dearest Amara,', body: 'VERSION TWO CORRECTED', signature: '— Hussein', openingStyle: 'scroll', baseRev: staleRev } });
  check('correction save ok + rev bumped', put.status === 200 && put.json.letter.rev === staleRev + 1);
  const p2 = await call('POST', `/api/letters/${lid}/publish`, { cookie: A.cookie,
    body: { ...put.json.letter, baseRev: put.json.letter.rev } });
  check('republish ok', p2.status === 200 && !!p2.json.token);
  const oldLink = await call('POST', `/api/open/${p1.json.token}`, { body: { name: 'Amara' } });
  check('OLD shared link serves corrected text', oldLink.json.body === 'VERSION TWO CORRECTED' && oldLink.json.greeting === 'Dearest Amara,');
  check('OLD shared link serves corrected style', oldLink.json.openingStyle === 'scroll');
  const sealedOld = await call('GET', `/api/open/${p1.json.token}`);
  check('sealed payload style updated', sealedOld.json.openingStyle === 'scroll');
  const newLink = await call('POST', `/api/open/${p2.json.token}`, { body: { name: 'Amara' } });
  check('new link serves corrected text', newLink.json.body === 'VERSION TWO CORRECTED');

  // The bug: a stale autosave (pre-correction revision) landing late must
  // be refused, not revert the letter to the first published version.
  const stalePut = await call('PUT', `/api/letters/${lid}`, { cookie: A.cookie,
    body: { recipient: 'Amara', greeting: 'Dear Amara,', body: 'VERSION ONE', signature: '— H', openingStyle: 'wax', baseRev: staleRev } });
  check('stale autosave refused 409', stalePut.status === 409 && stalePut.json.code === 'STALE_LETTER');
  check('409 returns current corrected letter', stalePut.json.letter.body === 'VERSION TWO CORRECTED');
  const afterStale = await call('POST', `/api/open/${p1.json.token}`, { body: { name: 'Amara' } });
  check('correction survives stale autosave', afterStale.json.body === 'VERSION TWO CORRECTED');

  // Atomic edit+republish: correction carried only in the publish request.
  const cur = (await call('GET', '/api/letters', { cookie: A.cookie })).json.letters.find(l => l.id === lid);
  const p3 = await call('POST', `/api/letters/${lid}/publish`, { cookie: A.cookie,
    body: { ...cur, body: 'VERSION THREE', openingStyle: 'modern', baseRev: cur.rev } });
  check('atomic publish ok', p3.status === 200);
  const v3 = await call('POST', `/api/open/${p1.json.token}`, { body: { name: 'Amara' } });
  check('atomic correction on old link', v3.json.body === 'VERSION THREE' && v3.json.openingStyle === 'modern');
  const stalePublish = await call('POST', `/api/letters/${lid}/publish`, { cookie: A.cookie,
    body: { ...cur, body: 'VERSION ONE', baseRev: cur.rev } });
  check('stale republish refused 409', stalePublish.status === 409 && stalePublish.json.code === 'STALE_LETTER');

  // Photos added/captioned after publish show on the same link.
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), Buffer.alloc(64)]);
  const up = await call('POST', `/api/letters/${lid}/photos`, { cookie: A.cookie,
    body: { data: 'data:image/png;base64,' + png.toString('base64'), caption: 'first caption' } });
  check('photo added after publish', up.status === 200 && up.json.letter.photos.length === 1);
  const withPhoto = await call('POST', `/api/open/${p1.json.token}`, { body: { name: 'Amara' } });
  check('recipient sees new photo on old link', withPhoto.json.photos.length === 1 && withPhoto.json.photos[0].caption === 'first caption');
  const capPut = await call('PUT', `/api/letters/${lid}`, { cookie: A.cookie,
    body: { photos: [{ id: up.json.letter.photos[0].id, caption: 'corrected caption', note: 'note' }], baseRev: up.json.letter.rev } });
  check('caption correction save ok', capPut.status === 200);
  const capOpen = await call('POST', `/api/open/${p1.json.token}`, { body: { name: 'Amara' } });
  check('recipient sees corrected caption', capOpen.json.photos[0].caption === 'corrected caption' && capOpen.json.body === 'VERSION THREE');

  console.log(`\n${pass} passed, ${fail} failed`); server.close(); process.exit(fail ? 1 : 0);
})().catch(e => { console.error(e); process.exit(1); });
