// Browser Web Push (VAPID + RFC 8291 aes128gcm), Node crypto only.
// VAPID keypair is generated once and kept in the private document store
// (push/vapid.json) unless VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY env is set.
// The private key never leaves the server.
const crypto = require('crypto');
const store = require('./store');

const b64u = b => Buffer.from(b).toString('base64url');
const unb64u = s => Buffer.from(String(s || ''), 'base64url');

function rawPublic(jwk) {
  return Buffer.concat([Buffer.from([4]), unb64u(jwk.x), unb64u(jwk.y)]);
}
function keyObject(jwk) {
  return crypto.createPrivateKey({ key: jwk, format: 'jwk' });
}

let vapidCache = null;
async function vapidKeys() {
  if (vapidCache) return vapidCache;
  if (process.env.VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY) {
    // env form: base64url raw public (65B) + base64url private scalar (32B)
    const pub = unb64u(process.env.VAPID_PUBLIC_KEY);
    vapidCache = {
      publicKey: process.env.VAPID_PUBLIC_KEY,
      jwk: {
        kty: 'EC', crv: 'P-256',
        x: b64u(pub.subarray(1, 33)), y: b64u(pub.subarray(33, 65)),
        d: process.env.VAPID_PRIVATE_KEY,
      },
    };
    return vapidCache;
  }
  let rec = await store.getJSON('push/vapid.json').catch(() => null);
  if (!rec || !rec.jwk) {
    const { privateKey } = crypto.generateKeyPairSync('ec', { namedCurve: 'P-256' });
    const jwk = privateKey.export({ format: 'jwk' });
    rec = { jwk, createdAt: Date.now() };
    // insert-only where possible so two cold starts don't mint two keys
    const won = store.putIfAbsent
      ? await store.putIfAbsent('push/vapid.json', Buffer.from(JSON.stringify(rec)), 'application/json').catch(() => false)
      : false;
    if (!won) {
      const existing = await store.getJSON('push/vapid.json').catch(() => null);
      if (existing && existing.jwk) rec = existing;
      else await store.putJSON('push/vapid.json', rec);
    }
  }
  vapidCache = { publicKey: b64u(rawPublic(rec.jwk)), jwk: rec.jwk };
  return vapidCache;
}

function vapidJwt(endpoint, keys) {
  const aud = new URL(endpoint).origin;
  const header = b64u(JSON.stringify({ typ: 'JWT', alg: 'ES256' }));
  const payload = b64u(JSON.stringify({
    aud, exp: Math.floor(Date.now() / 1000) + 12 * 3600,
    sub: process.env.VAPID_SUBJECT || 'mailto:husseinkuti2020@gmail.com',
  }));
  const data = `${header}.${payload}`;
  const sig = crypto.sign('sha256', Buffer.from(data), {
    key: keyObject(keys.jwk), dsaEncoding: 'ieee-p1363',
  });
  return `${data}.${b64u(sig)}`;
}

// RFC 8291 payload encryption (aes128gcm content encoding).
function encryptPayload(subscription, plaintext) {
  const receiverPub = unb64u(subscription.keys.p256dh);
  const authSecret = unb64u(subscription.keys.auth);
  if (receiverPub.length !== 65 || receiverPub[0] !== 4) throw new Error('bad p256dh');
  if (authSecret.length < 16) throw new Error('bad auth secret');
  const ecdh = crypto.createECDH('prime256v1');
  const senderPub = ecdh.generateKeys(); // 65B uncompressed
  const shared = ecdh.computeSecret(receiverPub);
  const keyInfo = Buffer.concat([
    Buffer.from('WebPush: info\0'), receiverPub, senderPub,
  ]);
  const ikm = Buffer.from(crypto.hkdfSync('sha256', shared, authSecret, keyInfo, 32));
  const salt = crypto.randomBytes(16);
  const cek = Buffer.from(crypto.hkdfSync('sha256', ikm, salt,
    Buffer.from('Content-Encoding: aes128gcm\0'), 16));
  const nonce = Buffer.from(crypto.hkdfSync('sha256', ikm, salt,
    Buffer.from('Content-Encoding: nonce\0'), 12));
  const cipher = crypto.createCipheriv('aes-128-gcm', cek, nonce);
  const padded = Buffer.concat([Buffer.from(plaintext), Buffer.from([2])]);
  const ciphertext = Buffer.concat([cipher.update(padded), cipher.final(), cipher.getAuthTag()]);
  const rs = Buffer.alloc(4); rs.writeUInt32BE(4096);
  return Buffer.concat([salt, rs, Buffer.from([senderPub.length]), senderPub, ciphertext]);
}

const PUSH_HOSTS = [
  /(^|\.)fcm\.googleapis\.com$/,
  /(^|\.)push\.apple\.com$/,
  /(^|\.)push\.services\.mozilla\.com$/,
  /(^|\.)notify\.windows\.com$/,
  /(^|\.)push\.microsoft\.com$/,
];
function validEndpoint(endpoint) {
  let u; try { u = new URL(endpoint); } catch { return false; }
  if (process.env.PUSH_ALLOW_LOCAL === '1' &&
      (u.hostname === '127.0.0.1' || u.hostname === 'localhost')) return true;
  return u.protocol === 'https:' && PUSH_HOSTS.some(r => r.test(u.hostname));
}

// Returns {ok, expired, status}. Never throws.
async function sendPush(subscription, payloadObj) {
  try {
    if (!validEndpoint(subscription.endpoint)) return { ok: false, expired: true, status: 0 };
    const keys = await vapidKeys();
    const body = encryptPayload(subscription, JSON.stringify(payloadObj));
    const r = await fetch(subscription.endpoint, {
      method: 'POST',
      headers: {
        TTL: '86400', Urgency: 'normal',
        'Content-Encoding': 'aes128gcm',
        'Content-Type': 'application/octet-stream',
        Authorization: `vapid t=${vapidJwt(subscription.endpoint, keys)}, k=${keys.publicKey}`,
      },
      body,
    });
    return { ok: r.ok, expired: r.status === 404 || r.status === 410, status: r.status };
  } catch (e) {
    return { ok: false, expired: false, status: 0, error: e.message };
  }
}

module.exports = { vapidKeys, vapidJwt, encryptPayload, sendPush, validEndpoint };
