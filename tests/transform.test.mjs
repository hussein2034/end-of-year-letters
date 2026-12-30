// Unit tests for the legacy -> relational transform.
// Run: node --test tests/transform.test.mjs
// All fixtures are synthetic; no real user data.

import assert from 'node:assert/strict';
import test from 'node:test';
import {
  deterministicUuid,
  normalizeTimestamp,
  sha256Hex,
  transformLegacy,
} from '../scripts/migration/transform.mjs';
import { buildManifest, verifyAgainstManifest } from '../scripts/migration/export-legacy.mjs';

const doc = (path, obj) => ({ path, body_b64: Buffer.from(JSON.stringify(obj)).toString('base64') });
const blob = (path, text) => ({ path, body_b64: Buffer.from(text).toString('base64') });

const RAW_TOKEN = 'test-token-0123456789abcdef';

function fixtureRows() {
  return [
    doc('users/aaaa.json', {
      id: 'u1', email: 'Ada@Example.com', name: 'Ada Sender',
      createdAt: '2026-12-20T10:00:00Z',
    }),
    doc('profiles/u1.json', {
      username: '@AdaWrites', bio: 'hello', visibility: 'public',
      allowAnonymous: false, lastActiveAt: 1767000000,
    }),
    doc('users/bbbb.json', { id: 'u2', email: 'bola@example.com', displayName: 'Bola' }),
    doc('usernames/bolareads.json', { uid: 'u2' }),
    doc('letters/L1.json', {
      id: 'L1', ownerId: 'u1', recipientName: 'Bola', message: 'Dear Bola…',
      status: 'published', openingStyle: 'wax-seal', token: RAW_TOKEN,
      openedAt: '2026-12-26T09:00:00Z', createdAt: '2026-12-25T09:00:00Z',
      photos: [{ path: 'photos/L1/p1.jpg', caption: 'us', note: 'first', sortOrder: 0 }],
      replies: [{ senderName: 'Bola', message: 'Thank you!', createdAt: '2026-12-26T10:00:00Z' }],
    }),
    blob('photos/L1/p1.jpg', 'fake-jpeg-bytes'),
    blob('photos/L1/p2.png', 'fake-png-bytes'),
    doc('letters/L2.json', {
      id: 'L2', senderId: 'u1', to: 'Bola', body: 'direct one', published: true,
      style: 'scroll', tokenHash: sha256Hex('another-token-0123456789'),
      directTo: 'u2', anonymous: true, createdAt: 1766700000000,
    }),
    doc('inbox/u2/L2.json', { letterId: 'L2', state: 'read', sentAt: '2026-12-25T12:00:00Z' }),
    doc('reports/R1.json', { id: 'R1', letterId: 'L1', reason: 'spam?', status: 'pending' }),
    doc('blocks/u2.json', { blocked: ['u1'] }),
    doc('notifications/u1/n1.json', { type: 'letter_opened', payload: { letter_id: 'L1' }, read: true, createdAt: '2026-12-26T09:01:00Z' }),
    doc('business-campaigns/C1.json', { ownerId: 'u1', sentAt: '2026-12-10T00:00:00Z', recipients: ['a', 'b', 'c'] }),
    doc('business-usage/u1-2026-12.json', { userId: 'u1', month: '2026-12', sends: 5 }),
    doc('visits/2026-12-26.json', { day: '2026-12-26', country: 'NG', region: 'Kwara', city: 'Ilorin', count: 42 }),
    doc('released-usernames/oldname.json', { uid: 'u1', releasedAt: '2026-12-01T00:00:00Z' }),
    doc('ratelimit/x.json', { count: 3 }),
    doc('mystery/thing.json', { hello: 'world' }),
  ];
}

test('profiles merge users + profiles + usernames docs', () => {
  const out = transformLegacy(fixtureRows());
  assert.equal(out.counts.profiles, 2);
  const ada = out.profiles.find((p) => p.legacy_uid === 'u1');
  assert.equal(ada.email, 'ada@example.com');
  assert.equal(ada.display_name, 'Ada Sender');
  assert.equal(ada.username, 'adawrites');
  assert.equal(ada.allow_anonymous_direct, false);
  assert.ok(ada.last_active_at.startsWith('2025-') || ada.last_active_at.startsWith('2026-'));
  const bola = out.profiles.find((p) => p.legacy_uid === 'u2');
  assert.equal(bola.username, 'bolareads');
});

test('letters map fields, hash raw tokens, never leak them', () => {
  const out = transformLegacy(fixtureRows());
  assert.equal(out.counts.letters, 2);
  const l1 = out.letters.find((l) => l.legacy_id === 'L1');
  assert.equal(l1.opening_style, 'wax');
  assert.equal(l1.status, 'published');
  assert.equal(l1.owner_legacy_uid, 'u1');
  assert.equal(l1.id, deterministicUuid('letter', 'L1'));
  const link = out.letterLinks.find((x) => x.letter_id === l1.id);
  assert.equal(link.token_hash, sha256Hex(RAW_TOKEN));
  assert.ok(!JSON.stringify(out).includes(RAW_TOKEN), 'raw token must not appear in output');
});

test('photos merge embedded metadata with binary rows', () => {
  const out = transformLegacy(fixtureRows());
  assert.equal(out.counts.letterPhotos, 2);
  const p1 = out.letterPhotos.find((p) => p.legacy_path === 'photos/L1/p1.jpg');
  assert.equal(p1.caption, 'us');
  assert.equal(p1.has_blob, true);
  assert.equal(p1.mime, 'image/jpeg');
  assert.ok(p1.storage_path.startsWith('u1/'));
  const p2 = out.letterPhotos.find((p) => p.legacy_path === 'photos/L1/p2.png');
  assert.equal(p2.mime, 'image/png');
  assert.equal(p2.has_blob, true);
});

test('direct delivery, replies, reports, blocks, notifications', () => {
  const out = transformLegacy(fixtureRows());
  assert.equal(out.counts.directDeliveries, 1); // letter hint + inbox doc dedupe
  assert.equal(out.directDeliveries[0].recipient_legacy_uid, 'u2');
  assert.equal(out.directDeliveries[0].state, 'opened'); // "read" mapped
  assert.equal(out.directDeliveries[0].anonymous, true);
  assert.equal(out.counts.replies, 1);
  assert.equal(out.replies[0].message, 'Thank you!');
  assert.equal(out.counts.reports, 1);
  assert.equal(out.reports[0].status, 'open'); // "pending" mapped
  assert.deepEqual(out.blocks, [
    { blocker_legacy_uid: 'u2', blocked_legacy_uid: 'u1', created_at: null },
  ]);
  assert.equal(out.counts.notifications, 1);
  assert.equal(out.notifications[0].kind, 'letter_opened');
  assert.ok(out.notifications[0].read_at);
});

test('business usage takes max of counter vs campaigns; visits; released hold', () => {
  const out = transformLegacy(fixtureRows());
  assert.deepEqual(out.businessUsage, [{ legacy_uid: 'u1', month: '2026-12', sends: 5 }]);
  assert.deepEqual(out.visits, [
    { day: '2026-12-26', country: 'NG', region: 'Kwara', city: 'Ilorin', count: 42 },
  ]);
  assert.equal(out.releasedUsernames.length, 1);
  assert.equal(out.releasedUsernames[0].username, 'oldname');
  assert.equal(out.releasedUsernames[0].hold_until, '2026-12-31T00:00:00.000Z');
  assert.equal(out.skipped.not_migrated_ratelimit, 1);
  assert.equal(out.skipped.unknown_mystery, 1);
});

test('defensive: invalid rows warn and skip, never throw', () => {
  const out = transformLegacy([
    { path: '../escape.json', body_b64: 'e30=' },
    { path: 'users/bad.json', body_b64: Buffer.from('not json').toString('base64') },
    doc('users/noemail.json', { id: 'u9', name: 'No Email' }),
    doc('letters/orphan.json', { id: 'LX', ownerId: 'ghost', recipientName: 'X', message: 'hi', status: 'published' }),
    doc('letters/dupe.json', { id: 'LX', ownerId: 'ghost', message: 'again' }),
    null,
    { nope: true },
  ]);
  assert.equal(out.counts.profiles, 0);
  assert.equal(out.counts.letters, 0);
  assert.ok(out.warnings.length >= 4);
  assert.equal(out.skipped.profile_no_email, 1);
});

test('deterministic uuid + timestamp normalisation are stable', () => {
  assert.equal(deterministicUuid('letter', 'L1'), deterministicUuid('letter', 'L1'));
  assert.notEqual(deterministicUuid('letter', 'L1'), deterministicUuid('reply', 'L1'));
  assert.match(deterministicUuid('letter', 'L1'), /^[0-9a-f]{8}-[0-9a-f]{4}-5[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.equal(normalizeTimestamp(1766700000), normalizeTimestamp(1766700000000));
  assert.equal(normalizeTimestamp('not a date'), null);
  assert.equal(normalizeTimestamp(null), null);
});

test('manifest builds, verifies, and detects tampering', () => {
  const rows = fixtureRows();
  const { errors, manifest } = buildManifest(rows, 'export.json');
  assert.deepEqual(errors, []);
  assert.equal(manifest.total, rows.length);
  assert.equal(manifest.counts.letters, 2);
  assert.deepEqual(verifyAgainstManifest(rows, manifest), []);

  const tampered = [...rows];
  tampered[0] = doc('users/aaaa.json', { id: 'u1', email: 'changed@example.com' });
  const problems = verifyAgainstManifest(tampered, manifest);
  assert.ok(problems.some((p) => p.includes('checksum')));

  const dup = buildManifest([rows[0], rows[0]], 'export.json');
  assert.ok(dup.errors.some((e) => e.includes('duplicate')));
});

// Fixture mirroring the REAL legacy shapes in ~/workspace/letters-app
// (api/app.js / lib/push.js), epoch-ms timestamps and all. This is the
// shape the actual 6,365-row letters_store export will have.
test('real legacy shapes: ready/opened, tokenHashes+tokens/, push-subs, blocks, business, stats', () => {
  const t0 = 1766700000000;
  const hashA = sha256Hex('token-a');
  const hashB = sha256Hex('token-b');
  const hashRevoked = sha256Hex('token-revoked');
  const rows = [
    doc('users/aaa.json', { id: 'u1', email: 'ada@example.com', displayName: 'Ada', passHash: 'scrypt:x:y', tokenVersion: 0, createdAt: t0, lastActiveAt: t0 }),
    doc('profiles/u1.json', { uid: 'u1', username: 'stale-name', displayName: 'Ada', bio: '', visibility: 'private', allowDirectLetters: true, allowAnonymousDirectLetters: false, directFrom: 'accepted', createdAt: t0, updatedAt: t0 }),
    doc('usernames/adawrites.json', { username: 'adawrites', uid: 'u1', claimedAt: t0 }),
    doc('users/bbb.json', { id: 'u2', email: 'bola@example.com', displayName: 'Bola', passHash: 'scrypt:x:y', createdAt: t0, lastActiveAt: t0 }),
    doc('profiles/u2.json', { uid: 'u2', username: 'bola', displayName: 'Bola', bio: '', visibility: 'public', allowDirectLetters: true, allowAnonymousDirectLetters: true, directFrom: 'everyone', createdAt: t0, updatedAt: t0 }),
    doc('usernames/bola.json', { username: 'bola', uid: 'u2', claimedAt: t0 }),
    doc('released-usernames/oldname.json', { username: 'oldname', previousUid: 'u1', releasedAt: t0, holdUntil: t0 + 30 * 864e5 }),
    doc('letters/L1.json', {
      id: 'L1', ownerId: 'u1', status: 'opened', recipient: 'Bola', nicknames: ['B'],
      greeting: 'Dear Bola,', body: 'Thank you.', signature: 'With love, Ada', senderName: 'Ada',
      openingStyle: 'wax', replyEnabled: true, tokenHash: hashB, tokenHashes: [hashA, hashB],
      linkExpiresAt: t0 + 864e5, business: null, directDeliveries: [],
      photos: [
        { id: 'p1', path: 'photos/L1/p1.jpg', mime: 'image/jpeg', size: 15, caption: 'us', note: '', order: 0 },
        { id: 'p2', caption: 'gone', note: '', order: 1, erasedAt: t0 },
      ],
      openedAt: t0, createdAt: t0, updatedAt: t0,
    }),
    blob('photos/L1/p1.jpg', 'fake-jpeg-bytes'),
    doc(`tokens/${hashA}.json`, { letterId: 'L1' }),
    doc(`tokens/${hashB}.json`, { letterId: 'L1' }),
    doc(`revoked-tokens/${hashRevoked}.json`, { revokedAt: t0 }),
    // Anonymous direct copy: nonPublishable, no token, status ready.
    doc('letters/L2.json', {
      id: 'L2', ownerId: 'u1', status: 'ready', recipient: 'Bola', nicknames: [],
      greeting: 'Hi,', body: 'anon', signature: '', senderName: null, openingStyle: 'scroll',
      replyEnabled: false, anonymousCopy: true, nonPublishable: true, directOnly: true,
      tokenHash: null, tokenHashes: [], photos: [], directDeliveries: [], createdAt: t0, updatedAt: t0,
    }),
    doc('inbox/u2/i1.json', { id: 'i1', letterId: 'L2', fromUid: 'u1', fromUsername: null, fromDisplayName: null, anonymous: true, toUid: 'u2', toUsername: 'bola', state: 'reported', preview: '', createdAt: t0 }),
    doc('replies/L1/r1.json', { id: 'r1', letterId: 'L1', ownerId: 'u1', fromName: 'Bola', greeting: 'Dear Ada,', body: 'Thanks!', signature: 'Bola', createdAt: t0, readAt: null }),
    doc('blocks/u2/u1.json', { id: 'b1', uid: 'u2', blockedUid: 'u1', anonymous: true, createdAt: t0 }),
    doc('notifications/u2/n1.json', { id: 'n1', read: false, createdAt: t0, kind: 'direct-letter', inboxId: 'i1', anonymous: true, fromUsername: null, fromDisplayName: null, text: 'Anonymous sent you a letter' }),
    doc('push-subs/u2/deadbeef.json', { endpoint: 'https://fcm.googleapis.com/fcm/send/xyz', keys: { p256dh: 'k'.repeat(80), auth: 'a'.repeat(20) }, createdAt: t0 }),
    doc('push/vapid.json', { jwk: { kty: 'EC', crv: 'P-256', x: 'x', y: 'y', d: 'SECRET' }, createdAt: t0 }),
    doc('business-usage/u1/2026-12.json', { count: 2 }),
    doc('business-usage-res/u1/2026-12/res1.json', { id: 'res1', count: 3, createdAt: t0 }),
    doc('business-campaigns/c1.json', { id: 'c1', ownerId: 'u1', businessName: 'Ada Co', customerCount: 3, createdAt: t0 }),
    doc('letters/L3.json', {
      id: 'L3', ownerId: 'u1', status: 'ready', recipient: 'Customer', greeting: 'Dear Customer,',
      body: 'Thanks', signature: 'Ada Co', openingStyle: 'modern', replyEnabled: true,
      business: { campaignId: 'c1', name: 'Ada Co', brandColor: '#6d1220', templateId: 'thank-you' },
      tokenHash: sha256Hex('token-c'), tokenHashes: [sha256Hex('token-c')], photos: [], createdAt: t0, updatedAt: t0,
    }),
    doc('stats/visits/2026-12-26.json', { day: '2026-12-26', count: 42 }),
    doc('stats/geo/visitors.json', { since: t0, total: 42, countries: { NG: 42 }, regions: {}, cities: {} }),
    doc('password-resets/abc.json', { email: 'ada@example.com', expiresAt: t0, createdAt: t0 }),
    doc('letter-owners/u1/L1.json', { letterId: 'L1' }),
    doc('attempts/L1/deadbeef.json', { count: 1, lockedUntil: 0 }),
  ];
  const out = transformLegacy(rows);

  const ada = out.profiles.find((p) => p.legacy_uid === 'u1');
  assert.equal(ada.username, 'adawrites'); // canonical usernames/ beats stale profile field
  assert.equal(ada.allow_anonymous_direct, false); // allowAnonymousDirectLetters honoured
  assert.equal(ada.visibility, 'private');
  assert.equal(ada.direct_from, 'accepted');
  assert.ok(!JSON.stringify(out).includes('scrypt:'), 'passHash must not leak');
  assert.ok(!JSON.stringify(out).includes('SECRET'), 'VAPID private key must not leak');

  const l1 = out.letters.find((l) => l.legacy_id === 'L1');
  assert.equal(l1.status, 'published'); // legacy 'opened'
  assert.equal(l1.message, 'Dear Bola,\n\nThank you.\n\nWith love, Ada');
  assert.equal(l1.recipient_name, 'Bola');
  const links = out.letterLinks.filter((x) => x.letter_id === l1.id);
  assert.deepEqual(links.map((x) => x.token_hash).sort(), [hashA, hashB].sort()); // both live links
  assert.ok(links.every((x) => x.expires_at && !x.revoked_at));
  assert.equal(out.skipped.revoked_token_no_letter, 1);
  assert.equal(out.skipped.schema_gap_nicknames, 1);

  const l2 = out.letters.find((l) => l.legacy_id === 'L2');
  assert.equal(l2.status, 'published'); // legacy 'ready', direct-only
  assert.equal(out.skipped.published_no_token, undefined);
  assert.equal(out.directDeliveries.length, 1);
  assert.equal(out.directDeliveries[0].state, 'blocked'); // legacy 'reported'
  assert.equal(out.directDeliveries[0].anonymous, true);
  assert.equal(out.directDeliveries[0].recipient_legacy_uid, 'u2');

  assert.equal(out.replies[0].sender_name, 'Bola'); // fromName
  assert.equal(out.replies[0].message, 'Dear Ada,\n\nThanks!\n\nBola');
  assert.deepEqual(out.blocks, [{ blocker_legacy_uid: 'u2', blocked_legacy_uid: 'u1', created_at: new Date(t0).toISOString() }]);
  assert.equal(out.notifications[0].kind, 'direct-letter');
  assert.equal(out.pushSubscriptions.length, 1);
  assert.equal(out.pushSubscriptions[0].legacy_uid, 'u2');
  assert.equal(out.skipped.not_migrated_push, 1);

  assert.deepEqual(out.businessUsage, [{ legacy_uid: 'u1', month: '2026-12', sends: 5 }]); // 2 counter + 3 reservation, campaign not double-counted
  const l3 = out.letters.find((l) => l.legacy_id === 'L3');
  assert.equal(l3.is_business, true);
  assert.equal(l3.template_key, 'thank-you');

  assert.deepEqual(out.visits, [{ day: '2026-12-26', country: null, region: null, city: null, count: 42 }]);
  assert.equal(out.skipped.not_migrated_stats_geo, 1);
  assert.equal(out.releasedUsernames[0].previous_legacy_uid, 'u1'); // previousUid
  assert.equal(out.skipped['not_migrated_password-resets'], 1);
  assert.equal(out.skipped['not_migrated_letter-owners'], 1);
  assert.equal(out.skipped.not_migrated_attempts, 1);
  assert.equal(out.letterPhotos.length, 2); // live + erased metadata
  assert.equal(out.letterPhotos.find((p) => p.caption === 'gone').erased_at, new Date(t0).toISOString());
});
