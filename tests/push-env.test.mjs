// Push crypto + env/cron/photo-erasure unit tests. Synthetic keys only.
// Run: node --test tests/push-env.test.mjs
import assert from 'node:assert/strict';
import test from 'node:test';
import {
  b64urlToBytes, bytesToB64url, encryptPushPayload, pushPayloadForNotification,
  sendWebPush, validateVapidKeys,
} from '../apps/web/lib/server/push-core.mjs';
import {
  inspectEnv, isAuthorizedCron, pendingPhotoDeletions,
} from '../apps/web/lib/server/env-core.mjs';

async function makeKeys() {
  const pair = await crypto.subtle.generateKey(
    { name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits'],
  );
  const pub = new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey));
  const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
  return { pair, publicKey: bytesToB64url(pub), privateKey: jwk.d, pubBytes: pub };
}

test('vapid key validation accepts a real pair, rejects junk', async () => {
  const k = await makeKeys();
  assert.deepEqual(validateVapidKeys(k.publicKey, k.privateKey), []);
  assert.ok(validateVapidKeys('nope', 'nope').length >= 2);
  assert.ok(validateVapidKeys(k.publicKey, '').length >= 1);
});

test('aes128gcm payload decrypts back with the subscription keys (RFC 8291)', async () => {
  const ua = await makeKeys();
  const auth = crypto.getRandomValues(new Uint8Array(16));
  const subscription = {
    endpoint: 'https://push.example.com/send/abc',
    keys: { p256dh: ua.publicKey, auth: bytesToB64url(auth) },
  };
  const plaintext = JSON.stringify({ title: 'Letters', body: 'hi' });
  const body = await encryptPushPayload(subscription, plaintext);

  // Parse header: salt(16) rs(4) idlen(1) server public key, then ciphertext.
  const salt = body.slice(0, 16);
  const idlen = body[20];
  const asPublic = body.slice(21, 21 + idlen);
  const cipher = body.slice(21 + idlen);
  const asKey = await crypto.subtle.importKey(
    'raw', asPublic, { name: 'ECDH', namedCurve: 'P-256' }, false, [],
  );
  const shared = new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'ECDH', public: asKey }, ua.pair.privateKey, 256,
  ));
  const hkdf = async (s, ikm, info, len) => new Uint8Array(await crypto.subtle.deriveBits(
    { name: 'HKDF', hash: 'SHA-256', salt: s, info },
    await crypto.subtle.importKey('raw', ikm, 'HKDF', false, ['deriveBits']), len * 8,
  ));
  const enc = new TextEncoder();
  const info = new Uint8Array([...enc.encode('WebPush: info\0'), ...ua.pubBytes, ...asPublic]);
  const ikm = await hkdf(auth, shared, info, 32);
  const cek = await hkdf(salt, ikm, enc.encode('Content-Encoding: aes128gcm\0'), 16);
  const nonce = await hkdf(salt, ikm, enc.encode('Content-Encoding: nonce\0'), 12);
  const aes = await crypto.subtle.importKey('raw', cek, 'AES-GCM', false, ['decrypt']);
  const plain = new Uint8Array(await crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: nonce }, aes, cipher,
  ));
  assert.equal(plain[plain.length - 1], 2); // final-record delimiter
  assert.equal(new TextDecoder().decode(plain.slice(0, -1)), plaintext);
});

test('sendWebPush signs a verifiable VAPID JWT and classifies gone', async () => {
  const vapid = await makeKeys();
  const ua = await makeKeys();
  const subscription = {
    endpoint: 'https://push.example.com/send/xyz',
    keys: { p256dh: ua.publicKey, auth: bytesToB64url(crypto.getRandomValues(new Uint8Array(16))) },
  };
  let seen;
  const fakeFetch = async (url, init) => { seen = { url, init }; return { status: 410 }; };
  const res = await sendWebPush(subscription, { title: 'Letters' }, {
    publicKey: vapid.publicKey, privateKey: vapid.privateKey,
    subject: 'mailto:test@example.com',
  }, fakeFetch);
  assert.deepEqual(res, { ok: false, status: 410, gone: true });
  assert.equal(seen.init.headers['Content-Encoding'], 'aes128gcm');
  const m = seen.init.headers.Authorization.match(/^vapid t=([^,]+), k=(.+)$/);
  assert.ok(m); assert.equal(m[2], vapid.publicKey);
  const [h, p, sig] = m[1].split('.');
  const payload = JSON.parse(new TextDecoder().decode(b64urlToBytes(p)));
  assert.equal(payload.aud, 'https://push.example.com');
  assert.equal(payload.sub, 'mailto:test@example.com');
  const verifyKey = await crypto.subtle.importKey(
    'raw', vapid.pubBytes, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['verify'],
  );
  const ok = await crypto.subtle.verify(
    { name: 'ECDSA', hash: 'SHA-256' }, verifyKey, b64urlToBytes(sig),
    new TextEncoder().encode(`${h}.${p}`),
  );
  assert.equal(ok, true);
});

test('push payloads never leak sender identity or letter content', () => {
  const anon = pushPayloadForNotification({
    id: 'n1', kind: 'direct_letter',
    payload: { anonymous: true, delivery_id: 'd1', sender_name: 'Secret Person', message: 'secret-letter-text' },
  });
  assert.ok(!JSON.stringify(anon).includes('Secret'));
  assert.ok(!JSON.stringify(anon).includes('secret-letter-text'));
  assert.equal(anon.url, '/inbox');
  assert.equal(pushPayloadForNotification({ kind: 'letter_opened', payload: {} }).url, '/letters');
  assert.equal(pushPayloadForNotification({ kind: 'whatever' }).url, '/profile');
});

test('env inspection: features, placeholders, malformed values', () => {
  const empty = inspectEnv({});
  assert.deepEqual(empty.missingRequired.sort(), [
    'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY', 'NEXT_PUBLIC_SUPABASE_URL',
  ]);
  assert.equal(empty.features.aiDraft, false);
  const full = inspectEnv({
    NEXT_PUBLIC_SUPABASE_URL: 'https://rzoykwptulywqejitjku.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_x',
    SUPABASE_SECRET_KEY: 'secret', CRON_SECRET: 'cron', GEMINI_API_KEY: 'g',
  });
  assert.equal(full.features.photoErasure, true);
  assert.equal(full.features.pushSend, false); // no VAPID yet
  const bad = inspectEnv({
    NEXT_PUBLIC_SUPABASE_URL: 'http://evil.example.com',
    VAPID_SUBJECT: 'not-a-contact', GEMINI_MODEL: 'bad model!',
    SUPABASE_SECRET_KEY: 'placeholder',
  });
  assert.ok(bad.problems.length >= 3);
  assert.equal(bad.present.SUPABASE_SECRET_KEY, false);
});

test('cron auth + pending photo deletion selection', () => {
  assert.equal(isAuthorizedCron('Bearer s3cret', 's3cret'), true);
  assert.equal(isAuthorizedCron('Bearer wrong!', 's3cret'), false);
  assert.equal(isAuthorizedCron('Bearer s3cret', ''), false);
  assert.equal(isAuthorizedCron(null, 's3cret'), false);
  const rows = [
    { id: 1, storage_path: 'a.jpg', erased_at: '2026-01-01', storage_deleted_at: null },
    { id: 2, storage_path: 'b.jpg', erased_at: '2026-01-01', storage_deleted_at: '2026-01-02' },
    { id: 3, storage_path: null, erased_at: '2026-01-01', storage_deleted_at: null },
    { id: 4, storage_path: 'd.jpg', erased_at: null, storage_deleted_at: null },
  ];
  assert.deepEqual(pendingPhotoDeletions(rows).map((r) => r.id), [1]);
});
