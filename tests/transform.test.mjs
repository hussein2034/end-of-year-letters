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
