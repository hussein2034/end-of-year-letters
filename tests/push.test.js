// Browser push: VAPID + RFC8291 encryption + subscribe/direct-send trigger.
process.env.LETTERS_DATA_DIR = require('fs').mkdtempSync(require('os').tmpdir() + '/letters-push-');
process.env.SESSION_SECRET = 'push-test-secret';
process.env.PUSH_ALLOW_LOCAL = '1';
delete process.env.BLOB_READ_WRITE_TOKEN;
const http = require('http'), crypto = require('crypto');
const handler = require('../api/app');
const push = require('../lib/push');
let pass = 0, fail = 0;
const check = (n, c) => { console.log((c ? 'PASS' : 'FAIL') + ' ' + n); c ? pass++ : fail++; };
const b64u = b => Buffer.from(b).toString('base64url');

// fake browser subscription keys
const ecdh = crypto.createECDH('prime256v1');
const receiverPub = ecdh.generateKeys();
const authSecret = crypto.randomBytes(16);
const subscription = {
  endpoint: null, // filled with local capture server
  keys: { p256dh: b64u(receiverPub), auth: b64u(authSecret) },
};
function decrypt(body) {
  const salt = body.subarray(0, 16), idlen = body[20];
  const senderPub = body.subarray(21, 21 + idlen);
  const ciphertext = body.subarray(21 + idlen);
  const shared = ecdh.computeSecret(senderPub);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, authSecret,
    Buffer.concat([Buffer.from('WebPush: info\0'), receiverPub, senderPub]), 32));
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt,
    Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt,
    Buffer.from('Content-Encoding: nonce\0'), 12));
  const decipher = crypto.createDecipheriv('aes-128-gcm', cek, nonce);
  decipher.setAuthTag(ciphertext.subarray(ciphertext.length - 16));
  const plain = Buffer.concat([
    decipher.update(ciphertext.subarray(0, ciphertext.length - 16)), decipher.final()]);
  return plain.subarray(0, plain.length - 1).toString(); // strip 0x02 delimiter
}

const captured = [];
const pushServer = http.createServer((req, res) => {
  const chunks = []; req.on('data', c => chunks.push(c));
  req.on('end', () => {
    captured.push({ headers: req.headers, body: Buffer.concat(chunks) });
    res.writeHead(captured.length > 1 ? 410 : 201); res.end();
  });
});
const server = http.createServer((req, res) => {
  const u = new URL(req.url, 'http://x');
  req.url = '/api/app?path=' + encodeURIComponent(u.pathname.replace(/^\/api\//, '')) +
    (u.search ? '&' + u.search.slice(1) : '');
  handler(req, res);
});
let base;
async function call(method, path, { cookie, body } = {}) {
  const r = await fetch(base + path, { method,
    headers: { 'Content-Type': 'application/json', ...(cookie ? { Cookie: cookie } : {}) },
    body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => ({})),
    cookie: (r.headers.get('set-cookie') || '').split(';')[0] };
}
(async () => {
  await new Promise(r => pushServer.listen(0, r));
  subscription.endpoint = `http://127.0.0.1:${pushServer.address().port}/push/abc`;
  await new Promise(r => server.listen(0, r));
  base = `http://127.0.0.1:${server.address().port}`;

  // crypto roundtrip
  const enc = push.encryptPayload(subscription, JSON.stringify({ title: 'Hi' }));
  check('aes128gcm decrypt roundtrip', JSON.parse(decrypt(enc)).title === 'Hi');
  check('endpoint allowlist rejects random https',
    !push.validEndpoint('https://evil.example.com/push') &&
    push.validEndpoint('https://fcm.googleapis.com/fcm/send/x'));

  const A = await call('POST', '/api/auth/signup', { body: { email: 'a@push.dev', password: 'password-a1', name: 'Amara' } });
  const B = await call('POST', '/api/auth/signup', { body: { email: 'b@push.dev', password: 'password-b1', name: 'Bola' } });
  await call('POST', '/api/profile/username', { cookie: B.cookie, body: { username: 'bola' } });

  const vk = await call('GET', '/api/push/vapid-public', { cookie: B.cookie });
  check('vapid public key served', vk.status === 200 && vk.json.publicKey.length > 80);
  check('vapid requires auth', (await call('GET', '/api/push/vapid-public')).status === 401);
  const sub = await call('POST', '/api/push/subscribe', { cookie: B.cookie, body: { subscription } });
  check('subscribe stored', sub.status === 200);
  check('bad endpoint rejected', (await call('POST', '/api/push/subscribe',
    { cookie: B.cookie, body: { subscription: { endpoint: 'https://evil.example.com/x', keys: subscription.keys } } })).status === 400);

  const created = await call('POST', '/api/letters', { cookie: A.cookie,
    body: { recipient: 'Bola', greeting: 'Dear Bola,', body: 'Hello there.', signature: '— Amara' } });
  const sent = await call('POST', `/api/letters/${created.json.letter.id}/send-direct`,
    { cookie: A.cookie, body: { username: 'bola', anonymous: true } });
  check('direct send ok', sent.status === 200);
  check('push delivered to endpoint', captured.length === 1);
  const payload = JSON.parse(decrypt(captured[0].body));
  check('anonymous push payload hides sender',
    payload.title === 'A letter arrived' && /Anonymous/.test(payload.body) && payload.url === '/#/inbox');
  check('vapid auth header present', /^vapid t=eyJ/.test(captured[0].headers.authorization || ''));
  // verify JWT signature against served public key
  const jwt = captured[0].headers.authorization.match(/t=([^,]+)/)[1];
  const [h, p2, sig] = jwt.split('.');
  const pub = Buffer.from(vk.json.publicKey, 'base64url');
  const pubKey = crypto.createPublicKey({ key: { kty: 'EC', crv: 'P-256',
    x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)) }, format: 'jwk' });
  check('vapid JWT signature valid', crypto.verify('sha256', Buffer.from(`${h}.${p2}`),
    { key: pubKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(sig, 'base64url')));

  // second send: endpoint now 410 -> subscription pruned
  const c2 = await call('POST', '/api/letters', { cookie: A.cookie,
    body: { recipient: 'Bola', greeting: 'Again,', body: 'Second.', signature: '— Amara' } });
  await call('POST', `/api/letters/${c2.json.letter.id}/send-direct`,
    { cookie: A.cookie, body: { username: 'bola' } });
  const c3 = await call('POST', '/api/letters', { cookie: A.cookie,
    body: { recipient: 'Bola', greeting: 'Third,', body: 'Third.', signature: '— Amara' } });
  await call('POST', `/api/letters/${c3.json.letter.id}/send-direct`,
    { cookie: A.cookie, body: { username: 'bola' } });
  check('expired subscription pruned (no 3rd push)', captured.length === 2);

  // unsubscribe path
  await call('POST', '/api/push/subscribe', { cookie: B.cookie, body: { subscription } });
  check('unsubscribe ok', (await call('POST', '/api/push/unsubscribe',
    { cookie: B.cookie, body: { endpoint: subscription.endpoint } })).status === 200);

  console.log(`\n${pass} passed, ${fail} failed`);
  server.close(); pushServer.close();
  process.exit(fail ? 1 : 0);
})();
