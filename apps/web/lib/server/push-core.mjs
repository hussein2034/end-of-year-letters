// Web Push sender (RFC 8030 + RFC 8291 aes128gcm + RFC 8292 VAPID),
// implemented on WebCrypto only so it runs on Cloudflare Workers (OpenNext)
// and Node >= 19 alike. No Node-only `web-push` dependency.
//
// Keys are the standard base64url forms produced by any VAPID generator:
// public = 65-byte uncompressed P-256 point, private = 32-byte scalar.
// Generate a pair once, put the public key in NEXT_PUBLIC_VAPID_PUBLIC_KEY
// and the private key ONLY in the server secret VAPID_PRIVATE_KEY.
// Rotating the pair invalidates every existing subscription.

const enc = new TextEncoder();

export function b64urlToBytes(s) {
  if (typeof s !== 'string' || !/^[A-Za-z0-9_-]+={0,2}$/.test(s.trim())) {
    throw new Error('invalid base64url');
  }
  const clean = s.trim().replace(/=+$/, '');
  const b64 = clean.replace(/-/g, '+').replace(/_/g, '/');
  const padded = b64 + '='.repeat((4 - (b64.length % 4)) % 4);
  const bin = atob(padded);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export function bytesToB64url(bytes) {
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function concat(...parts) {
  const len = parts.reduce((n, p) => n + p.length, 0);
  const out = new Uint8Array(len);
  let off = 0;
  for (const p of parts) { out.set(p, off); off += p.length; }
  return out;
}

async function hkdf(salt, ikm, info, length) {
  const key = await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt, info }, key, length * 8,
  );
  return new Uint8Array(bits);
}

export function validateVapidKeys(publicKey, privateKey) {
  const errors = [];
  let pub; let priv;
  try { pub = b64urlToBytes(publicKey || ''); } catch { errors.push('NEXT_PUBLIC_VAPID_PUBLIC_KEY is not base64url'); }
  try { priv = b64urlToBytes(privateKey || ''); } catch { errors.push('VAPID_PRIVATE_KEY is not base64url'); }
  if (pub && (pub.length !== 65 || pub[0] !== 0x04)) errors.push('VAPID public key must be a 65-byte uncompressed P-256 point');
  if (priv && priv.length !== 32) errors.push('VAPID private key must be 32 bytes');
  return errors;
}

async function vapidJwt(endpoint, publicKey, privateKey, subject, nowSec) {
  const pub = b64urlToBytes(publicKey);
  const header = bytesToB64url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
  const aud = new URL(endpoint).origin;
  const payload = bytesToB64url(enc.encode(JSON.stringify({
    aud, exp: nowSec + 12 * 60 * 60, sub: subject,
  })));
  const signingInput = `${header}.${payload}`;
  const key = await crypto.subtle.importKey('jwk', {
    kty: 'EC', crv: 'P-256',
    x: bytesToB64url(pub.slice(1, 33)),
    y: bytesToB64url(pub.slice(33, 65)),
    d: bytesToB64url(b64urlToBytes(privateKey)),
  }, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' }, key, enc.encode(signingInput),
  );
  return `${signingInput}.${bytesToB64url(new Uint8Array(sig))}`;
}

/** Encrypt a payload for one subscription (RFC 8291, aes128gcm). */
export async function encryptPushPayload(subscription, plaintext) {
  const uaPublic = b64urlToBytes(subscription.keys.p256dh);
  const authSecret = b64urlToBytes(subscription.keys.auth);
  if (uaPublic.length !== 65 || uaPublic[0] !== 0x04) throw new Error('subscription p256dh invalid');
  if (authSecret.length < 16) throw new Error('subscription auth secret too short');

  const ephemeral = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'],
  );
  const asPublic = new Uint8Array(await crypto.subtle.exportKey('raw', ephemeral.publicKey));
  const uaKey = await crypto.subtle.importKey(
    'raw', uaPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [],
  );
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: uaKey }, ephemeral.privateKey, 256,
  ));

  const ikm = await hkdf(
    authSecret, shared,
    concat(enc.encode('WebPush: info\0'), uaPublic, asPublic), 32,
  );
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aesKey = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['encrypt']);
  // Single record: payload + 0x02 final-record delimiter (no padding).
  const cipher = new Uint8Array(await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv: nonce }, aesKey, concat(enc.encode(plaintext), new Uint8Array([2])),
  ));
  const rs = new Uint8Array(4);
  new DataView(rs.buffer).setUint32(0, 4096);
  return concat(salt, rs, new Uint8Array([asPublic.length]), asPublic, cipher);
}

/**
 * Send one push. Returns { ok, status, gone } — `gone` (404/410) means the
 * subscription is dead and the caller should delete it. Never throws for a
 * push-service response; throws only for malformed keys/subscription.
 */
export async function sendWebPush(subscription, payload, vapid, fetchImpl = fetch) {
  const errors = validateVapidKeys(vapid.publicKey, vapid.privateKey);
  if (errors.length) throw new Error(errors.join('; '));
  if (!/^https:\/\//.test(subscription?.endpoint || '')) throw new Error('subscription endpoint must be https');
  const body = await encryptPushPayload(subscription, JSON.stringify(payload));
  const jwt = await vapidJwt(
    subscription.endpoint, vapid.publicKey, vapid.privateKey,
    vapid.subject, Math.floor(Date.now() / 1000),
  );
  const res = await fetchImpl(subscription.endpoint, {
    method: 'POST',
    headers: {
      Authorization: `vapid t=${jwt}, k=${vapid.publicKey}`,
      'Content-Encoding': 'aes128gcm',
      'Content-Type': 'application/octet-stream',
      TTL: String(vapid.ttlSeconds ?? 24 * 60 * 60),
      Urgency: 'normal',
    },
    body,
  });
  return { ok: res.status >= 200 && res.status < 300, status: res.status, gone: res.status === 404 || res.status === 410 };
}

/**
 * Notification row -> push payload. Deliberately content-free: no letter
 * body, and for anonymous direct letters no sender identity of any kind.
 */
export function pushPayloadForNotification(notification) {
  const kind = notification?.kind || '';
  const payload = notification?.payload || {};
  switch (kind) {
    case 'direct_letter':
      return {
        title: 'Letters',
        body: payload.anonymous
          ? 'Someone sent you a sealed letter.'
          : 'A sealed letter just landed in your inbox.',
        url: '/inbox', tag: `direct-${payload.delivery_id || notification.id || 'letter'}`,
      };
    case 'letter_opened':
      return { title: 'Letters', body: 'Your letter was opened.', url: '/letters', tag: `opened-${payload.letter_id || notification.id || 'letter'}` };
    case 'letter_reply':
    case 'reply':
      return { title: 'Letters', body: 'You received a reply to your letter.', url: '/inbox', tag: `reply-${payload.letter_id || notification.id || 'letter'}` };
    default:
      return { title: 'Letters', body: 'You have a new notification.', url: '/profile', tag: `notif-${notification?.id || 'x'}` };
  }
}
