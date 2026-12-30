// Pure mapping: legacy letters_store JSON documents -> relational rows.
//
// Legacy shapes verified against ~/workspace/letters-app (api/app.js,
// lib/store.js, lib/push.js, lib/admin-index.js) on 2026-12-30; see
// docs/MIGRATION_PLAN.md for the path/shape inventory. Aliases remain as a
// safety net, unknown/invalid values are skipped with a warning, and
// nothing here touches the network or the disk. Secret-bearing docs
// (users passHash, push/vapid.json, password-resets/) are never copied
// into the output.
// Raw share tokens are hashed (sha256 hex, matching letter_links.token_hash
// and the open_letter RPC) and never appear in the output.
//
// Input rows: [{ path, body_b64 }] (letters_store export) — also accepts
// { path, body } / { path, data } where body/data is a JSON string or object.
// Photo rows (photos/<letterLegacyId>/<file>) may carry binary body_b64;
// the blob itself is NOT copied into the output (has_blob flags it and the
// importer re-reads the export to upload it).

import crypto from 'node:crypto';

export const USERNAME_RE = /^[a-z0-9][a-z0-9._]{2,23}$/;
export const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const TOKEN_HASH_RE = /^[0-9a-f]{64}$/;

export function sha256Hex(input) {
  return crypto.createHash('sha256').update(input).digest('hex');
}

/** Stable UUID derived from a namespace + legacy key, so re-imports upsert
 *  the same row instead of duplicating it. */
export function deterministicUuid(namespace, key) {
  const hex = sha256Hex(`${namespace}:${key}`);
  const variant = ((parseInt(hex[16], 16) & 0x3) | 0x8).toString(16);
  return [
    hex.slice(0, 8),
    hex.slice(8, 12),
    `5${hex.slice(13, 16)}`,
    `${variant}${hex.slice(17, 20)}`,
    hex.slice(20, 32),
  ].join('-');
}

/** ISO string, epoch seconds/ms, or Date -> ISO string; anything else -> null. */
export function normalizeTimestamp(value) {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value === 'number' && Number.isFinite(value)) {
    const ms = value < 1e12 ? value * 1000 : value;
    const d = new Date(ms);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  if (typeof value === 'string') {
    if (/^\d{10,13}$/.test(value.trim())) return normalizeTimestamp(Number(value.trim()));
    const d = new Date(value);
    return Number.isNaN(d.getTime()) ? null : d.toISOString();
  }
  return null;
}

export function normalizeUsername(value) {
  if (typeof value !== 'string') return null;
  const u = value.trim().replace(/^@/, '').toLowerCase();
  // Legacy validateUsername also rejects '..' and trailing '.'/'_'.
  if (u.includes('..') || u.endsWith('.') || u.endsWith('_')) return null;
  return USERNAME_RE.test(u) ? u : null;
}

export function normalizeEmail(value) {
  if (typeof value !== 'string') return null;
  const e = value.trim().toLowerCase();
  return EMAIL_RE.test(e) ? e : null;
}

function pick(obj, keys) {
  if (!obj || typeof obj !== 'object') return undefined;
  for (const k of keys) {
    if (obj[k] !== undefined && obj[k] !== null && obj[k] !== '') return obj[k];
  }
  return undefined;
}

function asBool(value, fallback) {
  if (typeof value === 'boolean') return value;
  if (value === 'true' || value === 1) return true;
  if (value === 'false' || value === 0) return false;
  return fallback;
}

function asText(value, fallback = '') {
  return typeof value === 'string' ? value : value === null || value === undefined ? fallback : String(value);
}

function stem(path) {
  const base = path.split('/').pop() ?? '';
  return base.replace(/\.[^.]+$/, '');
}

/** Decode one export row. Returns { path, prefix, bytes, json, jsonError }. */
export function decodeRow(row) {
  const path = typeof row?.path === 'string' ? row.path.replace(/^\/+/, '') : '';
  const prefix = path.split('/')[0] ?? '';
  let bytes = null;
  let json = null;
  let jsonError = null;

  const raw = row?.body_b64 ?? row?.bodyB64 ?? row?.body ?? row?.data ?? row?.body_json ?? null;
  if (typeof raw === 'string' && (row?.body_b64 !== undefined || row?.bodyB64 !== undefined)) {
    bytes = Buffer.from(raw, 'base64');
  } else if (typeof raw === 'string') {
    bytes = Buffer.from(raw, 'utf8');
  } else if (raw && typeof raw === 'object') {
    json = raw;
    bytes = Buffer.from(JSON.stringify(raw), 'utf8');
  }

  if (json === null && bytes && bytes.length > 0 && prefix !== 'photos') {
    try {
      json = JSON.parse(bytes.toString('utf8'));
    } catch (err) {
      jsonError = err instanceof Error ? err.message : 'invalid JSON';
    }
  }
  return { path, prefix, bytes, json, jsonError };
}

const OPENING_STYLES = {
  wax: 'wax', seal: 'wax', 'wax-seal': 'wax',
  trifold: 'trifold', 'tri-fold': 'trifold', fold: 'trifold',
  scroll: 'scroll', modern: 'modern', classic: 'modern',
};
const LETTER_STATUSES = {
  // Real legacy statuses (api/app.js): 'draft' | 'ready' (published or
  // direct-sent, link live) | 'opened'. Revamp resolve_letter_link requires
  // status='published', so ready/opened must map to published.
  draft: 'draft', ready: 'published', opened: 'published',
  published: 'published', live: 'published', sent: 'published',
  revoked: 'revoked', unpublished: 'revoked', archived: 'archived', deleted: 'archived',
};
const DELIVERY_STATES = {
  pending: 'pending', new: 'pending', accepted: 'accepted', opened: 'opened',
  read: 'opened', blocked: 'blocked', declined: 'blocked', rejected: 'blocked',
  reported: 'blocked', // legacy inbox state after block/report action
};
const REPORT_STATUSES = {
  open: 'open', pending: 'open', new: 'open',
  resolved: 'resolved', closed: 'resolved', dismissed: 'dismissed', rejected: 'dismissed',
};
const MIME_BY_EXT = {
  jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp',
  gif: 'image/gif', heic: 'image/heic', heif: 'image/heif',
};

function tokenHashFrom(doc) {
  const hash = pick(doc, ['tokenHash', 'token_hash', 'shareTokenHash', 'linkTokenHash', 'hash']);
  if (typeof hash === 'string' && TOKEN_HASH_RE.test(hash.trim().toLowerCase())) {
    return hash.trim().toLowerCase();
  }
  const raw = pick(doc, ['token', 'shareToken', 'linkToken', 'share_token']);
  if (typeof raw === 'string' && raw.trim().length >= 8) return sha256Hex(raw.trim());
  const url = pick(doc, ['shareUrl', 'share_url', 'link', 'url']);
  if (typeof url === 'string') {
    const m = url.match(/\/l\/([A-Za-z0-9._~-]{8,})/);
    if (m) return sha256Hex(m[1]);
  }
  return null;
}

/** All live link hashes on a letter doc: tokenHash + tokenHashes[] (legacy
 *  keeps up to 5 issued links valid; tokens/<hash>.json docs are merged in
 *  later and are authoritative). */
function tokenHashesFrom(doc) {
  const out = new Set();
  const single = tokenHashFrom(doc);
  if (single) out.add(single);
  if (Array.isArray(doc?.tokenHashes)) {
    for (const h of doc.tokenHashes) {
      if (typeof h === 'string' && TOKEN_HASH_RE.test(h.trim().toLowerCase())) out.add(h.trim().toLowerCase());
    }
  }
  return [...out];
}

/** Legacy letter/reply text is greeting + body + signature in separate
 *  fields; the revamp schema has a single message column, so compose
 *  losslessly (blank-line separated) instead of dropping greeting/signature. */
function composeMessage(doc) {
  const direct = pick(doc, ['message', 'text', 'content']);
  if (typeof direct === 'string' && direct.trim()) return direct;
  const parts = [doc?.greeting, doc?.body, doc?.signature]
    .filter((x) => typeof x === 'string' && x.trim());
  return parts.join('\n\n');
}

/**
 * Transform legacy export rows into relational row sets.
 * Profiles carry legacy_uid (no new uuid yet — the importer resolves/creates
 * the Supabase Auth user and fills id). Letters etc. carry deterministic ids
 * and reference owners/recipients by legacy_uid for the importer to resolve.
 */
export function transformLegacy(rows) {
  const warnings = [];
  const warn = (msg) => warnings.push(msg);
  const skipped = {};

  const decoded = [];
  const seenPaths = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    const d = decodeRow(row);
    if (!d.path || d.path.includes('..')) {
      warn(`skipped row with invalid path: ${JSON.stringify(row?.path ?? null)}`);
      skipped.invalid_path = (skipped.invalid_path ?? 0) + 1;
      continue;
    }
    if (seenPaths.has(d.path)) {
      warn(`duplicate path ignored: ${d.path}`);
      skipped.duplicate_path = (skipped.duplicate_path ?? 0) + 1;
      continue;
    }
    seenPaths.add(d.path);
    if (d.jsonError) {
      warn(`invalid JSON at ${d.path}: ${d.jsonError}`);
      skipped.invalid_json = (skipped.invalid_json ?? 0) + 1;
      continue;
    }
    decoded.push(d);
  }
  const byPrefix = (prefix) => decoded.filter((d) => d.prefix === prefix);

  // ---- profiles: users/ + profiles/ merged, usernames/ assigned ----------
  const profilesByUid = new Map();
  const profilesByEmail = new Map();
  const profilesByUsername = new Map();
  // Every legacy uid ever seen for a merged profile (duplicate-email
  // accounts) -> profile, so their letters/inbox still resolve.
  const profileAliases = new Map();

  function upsertProfile(legacyUid, fields, sourcePath) {
    const email = normalizeEmail(fields.email);
    let profile = (legacyUid && profilesByUid.get(legacyUid)) || (email && profilesByEmail.get(email)) || null;
    if (!profile) {
      if (!legacyUid && !email) {
        warn(`profile without uid or email skipped: ${sourcePath}`);
        skipped.profile_no_identity = (skipped.profile_no_identity ?? 0) + 1;
        return null;
      }
      profile = {
        legacy_uid: legacyUid || `email:${email}`,
        email: email ?? null,
        display_name: null,
        username: null,
        bio: '',
        visibility: 'public',
        allow_direct_letters: true,
        allow_anonymous_direct: true,
        direct_from: 'everyone',
        last_active_at: null,
        created_at: null,
        updated_at: null,
      };
    }
    if (legacyUid && profile.legacy_uid.startsWith('email:')) profile.legacy_uid = legacyUid;
    if (email && !profile.email) profile.email = email;
    for (const key of ['display_name', 'bio', 'visibility', 'direct_from', 'last_active_at', 'created_at', 'updated_at']) {
      if (fields[key] !== undefined && fields[key] !== null && fields[key] !== '') profile[key] = fields[key];
    }
    for (const key of ['allow_direct_letters', 'allow_anonymous_direct']) {
      if (fields[key] !== undefined) profile[key] = fields[key];
    }
    const username = normalizeUsername(fields.username);
    if (fields.username && !username) warn(`invalid username dropped for ${profile.legacy_uid}: ${sourcePath}`);
    if (username) {
      const holder = profilesByUsername.get(username);
      if (holder && holder !== profile) {
        warn(`username ${username} claimed by two profiles; keeping first (${sourcePath})`);
      } else {
        profile.username = username;
        profilesByUsername.set(username, profile);
      }
    }
    profilesByUid.set(profile.legacy_uid, profile);
    if (legacyUid) profileAliases.set(legacyUid, profile);
    profileAliases.set(profile.legacy_uid, profile);
    if (profile.email) profilesByEmail.set(profile.email, profile);
    return profile;
  }

  function profileFields(doc) {
    return {
      email: pick(doc, ['email', 'emailAddress']),
      display_name: pick(doc, ['displayName', 'display_name', 'name', 'fullName']) ?? null,
      username: pick(doc, ['username', 'handle']),
      bio: asText(pick(doc, ['bio', 'about']), ''),
      // Only set when present: users/ docs carry none of these and must
      // not reset a profiles/ doc's privacy choices to defaults.
      visibility: pick(doc, ['visibility']) === undefined && doc?.isPrivate === undefined
        ? undefined
        : pick(doc, ['visibility']) === 'private' || doc?.isPrivate === true ? 'private' : 'public',
      allow_direct_letters: pick(doc, ['allowDirectLetters', 'allow_direct_letters', 'directLetters']) === undefined
        ? undefined
        : asBool(pick(doc, ['allowDirectLetters', 'allow_direct_letters', 'directLetters']), true),
      // Real legacy field is allowAnonymousDirectLetters (defaultProfile).
      allow_anonymous_direct: pick(doc, ['allowAnonymousDirectLetters', 'allowAnonymousDirect', 'allow_anonymous_direct', 'allowAnonymous', 'anonymousDirect']) === undefined
        ? undefined
        : asBool(pick(doc, ['allowAnonymousDirectLetters', 'allowAnonymousDirect', 'allow_anonymous_direct', 'allowAnonymous', 'anonymousDirect']), true),
      direct_from: ['everyone', 'accepted'].includes(pick(doc, ['directFrom', 'direct_from']))
        ? pick(doc, ['directFrom', 'direct_from']) : undefined,
      last_active_at: normalizeTimestamp(pick(doc, ['lastActiveAt', 'last_active_at', 'lastSeenAt'])),
      created_at: normalizeTimestamp(pick(doc, ['createdAt', 'created_at', 'joinedAt', 'signupAt'])),
      updated_at: normalizeTimestamp(pick(doc, ['updatedAt', 'updated_at'])),
    };
  }

  for (const d of byPrefix('users')) {
    if (!d.json || typeof d.json !== 'object') { warn(`users doc not an object: ${d.path}`); continue; }
    const uid = asText(pick(d.json, ['id', 'uid', 'userId', 'user_id', '_id']), '') || stem(d.path);
    upsertProfile(uid, profileFields(d.json), d.path);
  }
  for (const d of byPrefix('profiles')) {
    if (!d.json || typeof d.json !== 'object') { warn(`profiles doc not an object: ${d.path}`); continue; }
    const uid = asText(pick(d.json, ['id', 'uid', 'userId', 'user_id', '_id']), '') || stem(d.path);
    upsertProfile(uid, profileFields(d.json), d.path);
  }
  for (const d of byPrefix('usernames')) {
    const username = normalizeUsername(stem(d.path)) || normalizeUsername(pick(d.json, ['username']));
    const uid = asText(pick(d.json, ['uid', 'userId', 'user_id', 'id', 'ownerId']), '');
    const email = normalizeEmail(pick(d.json, ['email']));
    const profile = (uid && (profilesByUid.get(uid) || profileAliases.get(uid)))
      || (email && profilesByEmail.get(email)) || null;
    if (!username || !profile) {
      warn(`username doc could not be assigned: ${d.path}`);
      skipped.username_unassigned = (skipped.username_unassigned ?? 0) + 1;
      continue;
    }
    // usernames/<name>.json is the canonical claim record; a stale
    // profiles/<uid>.json username field must not override it (legacy
    // search resolves through this record).
    const holder = profilesByUsername.get(username);
    if (holder && holder !== profile) {
      warn(`username ${username} in profile field of ${holder.legacy_uid} overridden by canonical record for ${profile.legacy_uid}`);
      holder.username = null;
    }
    if (profile.username && profile.username !== username) {
      warn(`profile ${profile.legacy_uid} username ${profile.username} overridden by canonical ${username}`);
      if (profilesByUsername.get(profile.username) === profile) profilesByUsername.delete(profile.username);
    }
    profile.username = username;
    profilesByUsername.set(username, profile);
  }

  // Profiles without a usable email cannot become Supabase Auth users.
  const profiles = [];
  for (const profile of profilesByUid.values()) {
    if (!profile.email) {
      warn(`profile ${profile.legacy_uid} has no valid email; excluded from import`);
      skipped.profile_no_email = (skipped.profile_no_email ?? 0) + 1;
      continue;
    }
    profile.created_at = profile.created_at ?? profile.updated_at ?? new Date(0).toISOString();
    profile.updated_at = profile.updated_at ?? profile.created_at;
    profiles.push(profile);
  }
  const importableUids = new Set(profiles.map((p) => p.legacy_uid));
  const resolveUid = (uid, email, username) => {
    const byUid = uid && (profilesByUid.get(String(uid)) || profileAliases.get(String(uid)));
    if (byUid && importableUids.has(byUid.legacy_uid)) return byUid.legacy_uid;
    const e = normalizeEmail(email);
    const byEmail = e && profilesByEmail.get(e);
    if (byEmail && importableUids.has(byEmail.legacy_uid)) return byEmail.legacy_uid;
    const u = normalizeUsername(username);
    const byName = u && profilesByUsername.get(u);
    if (byName && importableUids.has(byName.legacy_uid)) return byName.legacy_uid;
    return null;
  };

  // ---- letters (+ links, embedded photos/replies, direct hints) ----------
  const letters = [];
  const letterLinks = [];
  const letterPhotos = [];
  const directDeliveries = [];
  const replies = [];
  const lettersByLegacyId = new Map();
  const seenTokenHashes = new Set();
  const linkByHash = new Map();
  const photoKeys = new Set();
  // Fields with no revamp column yet: counted and surfaced once in the
  // dry-run plan instead of being silently dropped per letter.
  const schemaGap = { nicknames: 0, senderName: 0, replyDisabled: 0, businessName: 0 };

  function addLink(letter, hash, { revokedAt = null, expiresAt = null, createdAt = null } = {}) {
    if (!hash || !TOKEN_HASH_RE.test(hash)) return false;
    const existing = linkByHash.get(hash);
    if (existing) {
      if (existing.letter_id !== letter.id) {
        warn(`token hash claimed by two letters; keeping first (${letter.legacy_id} skipped)`);
        skipped.duplicate_token = (skipped.duplicate_token ?? 0) + 1;
        return false;
      }
      // Revoked tombstone wins over a live record (legacy checks
      // revoked-tokens/ first in findLetterByToken).
      if (revokedAt && !existing.revoked_at) existing.revoked_at = revokedAt;
      if (expiresAt && !existing.expires_at) existing.expires_at = expiresAt;
      return true;
    }
    const link = {
      id: deterministicUuid('letter_link', hash),
      letter_id: letter.id,
      token_hash: hash,
      expires_at: expiresAt,
      revoked_at: revokedAt,
      created_at: createdAt ?? letter.created_at,
    };
    linkByHash.set(hash, link);
    seenTokenHashes.add(hash);
    letterLinks.push(link);
    return true;
  }

  function addPhoto(letter, photo, sourcePath) {
    const legacyPath = photo.legacy_path || null;
    const key = legacyPath
      || `${letter.legacy_id}:${photo.legacy_photo_id ?? ''}:${photo.sort_order}:${photo.caption ?? ''}`;
    if (photoKeys.has(key)) return;
    photoKeys.add(key);
    const fileName = (legacyPath?.split('/').pop() || `photo-${photo.sort_order}.jpg`).replace(/[^\w.-]+/g, '_');
    letterPhotos.push({
      id: deterministicUuid('letter_photo', key),
      letter_id: letter.id,
      legacy_path: legacyPath,
      // First segment is the owner legacy uid; the importer rewrites it to
      // the new auth uuid so storage owner-folder RLS matches.
      storage_path: `${letter.owner_legacy_uid}/${letter.id}/${fileName}`,
      mime: photo.mime ?? MIME_BY_EXT[fileName.split('.').pop()?.toLowerCase()] ?? null,
      size_bytes: photo.size_bytes ?? null,
      caption: asText(photo.caption, ''),
      note: asText(photo.note, ''),
      sort_order: photo.sort_order ?? 0,
      erased_at: photo.erased_at ?? null,
      created_at: photo.created_at ?? letter.created_at,
      has_blob: Boolean(photo.has_blob),
      _source: sourcePath,
    });
  }

  function addReply(letter, doc, sourcePath, indexHint = '') {
    // Real reply doc: {id, letterId, ownerId, fromName, greeting, body,
    // signature, createdAt, readAt} at replies/<letterId>/<id>.json.
    const message = composeMessage(doc).trim();
    if (!message) { warn(`reply without message skipped: ${sourcePath}`); return; }
    const legacyKey = asText(pick(doc, ['id', '_id']), '') || `${letter.legacy_id}:${indexHint}:${sha256Hex(message).slice(0, 12)}`;
    replies.push({
      id: deterministicUuid('reply', legacyKey),
      letter_id: letter.id,
      sender_name: pick(doc, ['fromName', 'senderName', 'sender_name', 'name', 'from']) ?? null,
      message,
      created_at: normalizeTimestamp(pick(doc, ['createdAt', 'created_at', 'sentAt'])) ?? letter.created_at,
    });
  }

  function addDelivery(letter, recipientUid, doc, sourcePath) {
    if (!recipientUid) {
      warn(`direct delivery with unknown recipient skipped: ${sourcePath}`);
      skipped.delivery_no_recipient = (skipped.delivery_no_recipient ?? 0) + 1;
      return;
    }
    const rawState = asText(pick(doc, ['state', 'status']), 'pending').toLowerCase();
    const state = DELIVERY_STATES[rawState] ?? 'pending';
    if (!DELIVERY_STATES[rawState]) warn(`unknown delivery state "${rawState}" mapped to pending: ${sourcePath}`);
    const existing = directDeliveries.find(
      (x) => x.letter_id === letter.id && x.recipient_legacy_uid === recipientUid);
    if (existing) {
      // Same delivery seen twice (letter hint + inbox doc): keep the most
      // advanced state rather than whichever came first.
      const rank = { pending: 0, accepted: 1, opened: 2, blocked: 3 };
      if (rank[state] > rank[existing.state]) existing.state = state;
      existing.anonymous = existing.anonymous || asBool(pick(doc, ['anonymous', 'isAnonymous']), false);
      existing.opened_at = existing.opened_at
        ?? normalizeTimestamp(pick(doc, ['openedAt', 'opened_at', 'readAt']));
      const sentAt = normalizeTimestamp(pick(doc, ['sentAt', 'sent_at', 'createdAt', 'created_at']));
      if (sentAt && sentAt < existing.sent_at) existing.sent_at = sentAt;
      skipped.delivery_duplicate_merged = (skipped.delivery_duplicate_merged ?? 0) + 1;
      return;
    }
    directDeliveries.push({
      id: deterministicUuid('direct_delivery', `${letter.legacy_id}:${recipientUid}`),
      letter_id: letter.id,
      recipient_legacy_uid: recipientUid,
      anonymous: asBool(pick(doc, ['anonymous', 'isAnonymous']), false),
      state,
      sent_at: normalizeTimestamp(pick(doc, ['sentAt', 'sent_at', 'createdAt', 'created_at'])) ?? letter.created_at,
      opened_at: normalizeTimestamp(pick(doc, ['openedAt', 'opened_at', 'readAt'])),
    });
  }

  for (const d of byPrefix('letters')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') { warn(`letters doc not an object: ${d.path}`); continue; }
    const legacyId = asText(pick(doc, ['id', '_id', 'letterId']), '') || stem(d.path);
    if (lettersByLegacyId.has(legacyId)) {
      warn(`duplicate letter legacy id ignored: ${legacyId} (${d.path})`);
      skipped.duplicate_letter = (skipped.duplicate_letter ?? 0) + 1;
      continue;
    }
    const ownerUid = resolveUid(
      pick(doc, ['ownerId', 'owner_id', 'senderId', 'userId', 'uid', 'createdBy', 'authorId']),
      pick(doc, ['ownerEmail', 'senderEmail', 'email']),
      pick(doc, ['ownerUsername', 'senderUsername']),
    );
    if (!ownerUid) {
      warn(`letter ${legacyId} has unknown owner; skipped (${d.path})`);
      skipped.letter_no_owner = (skipped.letter_no_owner ?? 0) + 1;
      continue;
    }
    const rawStatus = asText(pick(doc, ['status', 'state']), '').toLowerCase();
    let status = LETTER_STATUSES[rawStatus];
    if (!status) {
      status = asBool(pick(doc, ['published', 'isPublished']), false) ? 'published' : 'draft';
      if (rawStatus) warn(`unknown letter status "${rawStatus}" mapped to ${status}: ${d.path}`);
    }
    if (pick(doc, ['revokedAt', 'revoked_at'])) status = 'revoked';
    const rawStyle = asText(pick(doc, ['openingStyle', 'opening_style', 'style', 'opening']), 'wax').toLowerCase();
    const openingStyle = OPENING_STYLES[rawStyle] ?? 'wax';
    if (!OPENING_STYLES[rawStyle]) warn(`unknown opening style "${rawStyle}" mapped to wax: ${d.path}`);
    const createdAt = normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])) ?? new Date(0).toISOString();

    // Real letter doc: {id, ownerId, status, recipient, nicknames,
    // greeting, body, signature, senderName, openingStyle, replyEnabled,
    // photos[], tokenHash, tokenHashes[], linkExpiresAt, business|null,
    // directDeliveries[], nonPublishable?, openedAt, createdAt, updatedAt}.
    const business = doc.business && typeof doc.business === 'object' ? doc.business : null;
    if (Array.isArray(doc.nicknames) && doc.nicknames.length) schemaGap.nicknames += 1;
    if (doc.senderName) schemaGap.senderName += 1;
    if (doc.replyEnabled === false) schemaGap.replyDisabled += 1;
    if (business?.name) schemaGap.businessName += 1;
    const letter = {
      id: deterministicUuid('letter', legacyId),
      legacy_id: legacyId,
      owner_legacy_uid: ownerUid,
      recipient_name: asText(pick(doc, ['recipient', 'recipientName', 'recipient_name', 'to', 'name']), '').trim(),
      message: composeMessage(doc),
      opening_style: openingStyle,
      status,
      is_business: business ? true : asBool(pick(doc, ['isBusiness', 'is_business']), false),
      template_key: business?.templateId ?? pick(doc, ['templateKey', 'template_key']) ?? null,
      opened_at: normalizeTimestamp(pick(doc, ['openedAt', 'opened_at', 'firstOpenedAt'])),
      created_at: createdAt,
      updated_at: normalizeTimestamp(pick(doc, ['updatedAt', 'updated_at'])) ?? createdAt,
      _linkExpiresAt: normalizeTimestamp(pick(doc, ['linkExpiresAt', 'expiresAt', 'expires_at', 'expiry'])),
      _photosExpireAt: normalizeTimestamp(pick(doc, ['photosExpireAt'])),
      _directOnly: doc.nonPublishable === true || doc.directOnly === true || doc.anonymousCopy === true,
      _hasDirect: Array.isArray(doc.directDeliveries) && doc.directDeliveries.length > 0,
    };
    if (!letter.recipient_name && status === 'published') {
      warn(`published letter ${legacyId} missing recipient name (${d.path})`);
    }
    letters.push(letter);
    lettersByLegacyId.set(legacyId, letter);

    const hashes = tokenHashesFrom(doc);
    for (const hash of hashes) {
      addLink(letter, hash, {
        expiresAt: letter._linkExpiresAt,
        revokedAt: normalizeTimestamp(pick(doc, ['revokedAt', 'revoked_at'])),
        createdAt: normalizeTimestamp(pick(doc, ['publishedAt', 'published_at'])) ?? createdAt,
      });
    }
    if (!hashes.length && status === 'published' && !letter._directOnly && !letter._hasDirect) {
      // Direct-sent / anonymous-copy letters legitimately have no link;
      // only flag published letters with neither link nor delivery.
      warn(`published letter ${legacyId} has no token/hash; old link cannot be preserved`);
      skipped.published_no_token = (skipped.published_no_token ?? 0) + 1;
    }

    const photos = pick(doc, ['photos', 'images', 'memoryBook', 'memory_book']);
    if (Array.isArray(photos)) {
      photos.slice(0, 20).forEach((ph, i) => {
        if (!ph || typeof ph !== 'object') return;
        const legacyPath = asText(pick(ph, ['path', 'legacyPath', 'legacy_path', 'storagePath']), '') || null;
        addPhoto(letter, {
          legacy_path: legacyPath,
          legacy_photo_id: pick(ph, ['id']) ?? null,
          mime: pick(ph, ['mime', 'contentType', 'type']) ?? null,
          size_bytes: Number(pick(ph, ['size', 'sizeBytes', 'size_bytes'])) || null,
          caption: pick(ph, ['caption', 'title']) ?? '',
          note: pick(ph, ['note', 'description']) ?? '',
          sort_order: Number(pick(ph, ['order', 'sortOrder', 'sort_order']) ?? i),
          // Erased entries keep {id,caption,note,order,erasedAt} and no
          // path. A passed photosExpireAt means lazy erasure is due:
          // mark erased so the importer does not re-upload the blob.
          erased_at: normalizeTimestamp(pick(ph, ['erasedAt', 'erased_at']))
            ?? (letter._photosExpireAt && letter._photosExpireAt <= new Date().toISOString()
              ? letter._photosExpireAt
              : asBool(pick(ph, ['erased']), false) ? letter.opened_at : null),
          created_at: normalizeTimestamp(pick(ph, ['createdAt', 'created_at'])),
          has_blob: false,
        }, d.path);
      });
      if (photos.length > 5) warn(`letter ${legacyId} has ${photos.length} photos (product limit is 5); all kept`);
    }

    const embeddedReplies = pick(doc, ['replies']);
    if (Array.isArray(embeddedReplies)) {
      embeddedReplies.forEach((r, i) => { if (r && typeof r === 'object') addReply(letter, r, d.path, String(i)); });
    }

    const directUid = resolveUid(
      pick(doc, ['directTo', 'recipientId', 'recipient_id', 'toUserId']),
      pick(doc, ['recipientEmail']),
      pick(doc, ['recipientUsername', 'directUsername', 'toUsername']),
    );
    if (directUid) addDelivery(letter, directUid, doc, d.path);
  }

  // Binary photo rows: photos/<letterLegacyId>/<file>
  for (const d of byPrefix('photos')) {
    const parts = d.path.split('/');
    const letter = parts.length >= 3 ? lettersByLegacyId.get(parts[1]) : null;
    if (!letter) {
      warn(`photo row for unknown letter skipped: ${d.path}`);
      skipped.photo_no_letter = (skipped.photo_no_letter ?? 0) + 1;
      continue;
    }
    const existing = letterPhotos.find((p) => p.legacy_path === d.path);
    if (existing) {
      existing.has_blob = Boolean(d.bytes?.length);
      existing.size_bytes = existing.size_bytes ?? (d.bytes?.length || null);
    } else {
      addPhoto(letter, {
        legacy_path: d.path,
        size_bytes: d.bytes?.length || null,
        sort_order: letterPhotos.filter((p) => p.letter_id === letter.id).length,
        has_blob: Boolean(d.bytes?.length),
      }, d.path);
    }
  }

  // Authoritative link docs: tokens/<tokenHash>.json {letterId} (live)
  // and revoked-tokens/<tokenHash>.json {revokedAt} (tombstone -> 410).
  // These catch links the letter doc no longer lists (cap-5 rotation)
  // and must not be treated as unknown prefixes.
  for (const d of byPrefix('tokens')) {
    const hash = stem(d.path).toLowerCase();
    const letter = lettersByLegacyId.get(asText(pick(d.json, ['letterId', 'letter_id']), ''));
    if (!TOKEN_HASH_RE.test(hash) || !letter) {
      warn(`token doc for unknown letter/hash skipped: ${d.path}`);
      skipped.token_no_letter = (skipped.token_no_letter ?? 0) + 1;
      continue;
    }
    addLink(letter, hash, { expiresAt: letter._linkExpiresAt });
  }
  for (const d of byPrefix('revoked-tokens')) {
    const hash = stem(d.path).toLowerCase();
    if (!TOKEN_HASH_RE.test(hash)) continue;
    const revokedAt = normalizeTimestamp(pick(d.json, ['revokedAt', 'revoked_at'])) ?? new Date(0).toISOString();
    const existing = linkByHash.get(hash);
    if (existing) {
      if (!existing.revoked_at) existing.revoked_at = revokedAt;
    } else {
      // Tombstone for a letter that may be deleted: no letter_id to
      // attach to, so count it. Revamp answers generic not-found for
      // unknown tokens; the 410 distinction is lost for deleted letters.
      skipped.revoked_token_no_letter = (skipped.revoked_token_no_letter ?? 0) + 1;
    }
  }

  // ---- inbox / replies / notifications / blocks / reports -----------------
  for (const d of byPrefix('inbox')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const parts = d.path.split('/');
    const letterLegacyId = asText(pick(doc, ['letterId', 'letter_id', 'id']), '');
    const letter = lettersByLegacyId.get(letterLegacyId);
    if (!letter) {
      warn(`inbox doc for unknown letter skipped: ${d.path}`);
      skipped.inbox_no_letter = (skipped.inbox_no_letter ?? 0) + 1;
      continue;
    }
    // Real inbox doc: inbox/<recipientUid>/<itemId>.json
    // {id, letterId, fromUid, anonymous, toUid, toUsername, state, ...}.
    const recipientUid = resolveUid(
      pick(doc, ['toUid', 'recipientId', 'recipient_id', 'userId', 'uid']) ?? (parts.length >= 3 ? parts[1] : null),
      pick(doc, ['recipientEmail']),
      pick(doc, ['toUsername', 'recipientUsername']),
    );
    addDelivery(letter, recipientUid, doc, d.path);
  }

  for (const d of byPrefix('replies')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const letter = lettersByLegacyId.get(
      asText(pick(doc, ['letterId', 'letter_id']), '') || d.path.split('/')[1] || '');
    if (!letter) { warn(`reply for unknown letter skipped: ${d.path}`); skipped.reply_no_letter = (skipped.reply_no_letter ?? 0) + 1; continue; }
    addReply(letter, doc, d.path, stem(d.path));
  }

  const notifications = [];
  for (const d of byPrefix('notifications')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const parts = d.path.split('/');
    const uid = resolveUid(
      pick(doc, ['userId', 'user_id', 'uid', 'recipientId']) ?? (parts.length >= 3 ? parts[1] : null),
      pick(doc, ['email']), null);
    if (!uid) { warn(`notification for unknown user skipped: ${d.path}`); skipped.notification_no_user = (skipped.notification_no_user ?? 0) + 1; continue; }
    const legacyKey = asText(pick(doc, ['id', '_id']), '') || d.path;
    const payload = pick(doc, ['payload', 'data']);
    notifications.push({
      id: deterministicUuid('notification', legacyKey),
      legacy_uid: uid,
      kind: asText(pick(doc, ['kind', 'type']), 'legacy'),
      payload: payload && typeof payload === 'object' ? payload : { legacy: doc },
      read_at: normalizeTimestamp(pick(doc, ['readAt', 'read_at']))
        ?? (asBool(pick(doc, ['read', 'isRead']), false)
          ? normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])) : null),
      created_at: normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])) ?? new Date(0).toISOString(),
    });
  }

  const blocks = [];
  const blockKeys = new Set();
  function addBlock(blockerUid, blockedUid, createdAt, sourcePath) {
    if (!blockerUid || !blockedUid || blockerUid === blockedUid) {
      if (blockerUid !== blockedUid) warn(`block with unknown party skipped: ${sourcePath}`);
      return;
    }
    const key = `${blockerUid}:${blockedUid}`;
    if (blockKeys.has(key)) return;
    blockKeys.add(key);
    blocks.push({ blocker_legacy_uid: blockerUid, blocked_legacy_uid: blockedUid, created_at: createdAt });
  }
  for (const d of byPrefix('blocks')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const parts = d.path.split('/');
    const list = pick(doc, ['blocked', 'blockedIds', 'blocks']);
    const blocker = resolveUid(
      pick(doc, ['uid', 'blockerId', 'blocker_id', 'userId'])
        ?? (parts.length >= 3 ? parts[1] : Array.isArray(list) ? stem(d.path) : null),
      pick(doc, ['blockerEmail']), null);
    if (Array.isArray(list)) {
      for (const entry of list) {
        const blockedUid = typeof entry === 'string'
          ? resolveUid(entry, entry, entry)
          : resolveUid(pick(entry, ['id', 'uid', 'userId']), pick(entry, ['email']), pick(entry, ['username']));
        addBlock(blocker, blockedUid, normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])), d.path);
      }
    } else {
      const blockedUid = resolveUid(
        pick(doc, ['blockedUid', 'blockedId', 'blocked_id', 'targetId'])
          ?? (parts.length >= 3 ? stem(d.path) : null),
        pick(doc, ['blockedEmail']), pick(doc, ['blockedUsername']));
      addBlock(blocker, blockedUid, normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])), d.path);
    }
  }

  const reports = [];
  for (const d of byPrefix('reports')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const legacyId = asText(pick(doc, ['id', '_id']), '') || stem(d.path);
    const letter = lettersByLegacyId.get(asText(pick(doc, ['letterId', 'letter_id']), ''));
    if (!letter) warn(`report ${legacyId} references unknown letter; kept with letter_id null`);
    const rawStatus = asText(pick(doc, ['status', 'state']), 'open').toLowerCase();
    reports.push({
      id: deterministicUuid('report', legacyId),
      letter_id: letter?.id ?? null,
      legacy_id: legacyId,
      reason: asText(pick(doc, ['reason', 'message', 'details']), '') || null,
      status: REPORT_STATUSES[rawStatus] ?? 'open',
      created_at: normalizeTimestamp(pick(doc, ['createdAt', 'created_at', 'reportedAt'])) ?? new Date(0).toISOString(),
    });
  }

  // ---- push subscriptions ---------------------------------------------------
  const pushSubscriptions = [];
  // Real path: push-subs/<uid>/<sha256(endpoint)>.json {endpoint, keys,
  // createdAt}. push/vapid.json holds the VAPID private key: never
  // migrated here; it must move via server secrets or subs break.
  for (const d of [...byPrefix('push-subs'), ...byPrefix('push-subscriptions'), ...byPrefix('push_subscriptions')]) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const sub = pick(doc, ['subscription']) && typeof doc.subscription === 'object' ? doc.subscription : doc;
    const endpoint = asText(pick(sub, ['endpoint']), '');
    const parts = d.path.split('/');
    const uid = resolveUid(
      pick(doc, ['userId', 'user_id', 'uid']) ?? (parts.length >= 3 ? parts[1] : null),
      pick(doc, ['email']), null);
    if (!endpoint || !uid) {
      warn(`push subscription without endpoint/user skipped: ${d.path}`);
      skipped.push_invalid = (skipped.push_invalid ?? 0) + 1;
      continue;
    }
    pushSubscriptions.push({
      id: deterministicUuid('push_subscription', endpoint),
      legacy_uid: uid,
      endpoint,
      keys: pick(sub, ['keys']) && typeof sub.keys === 'object' ? sub.keys : {},
      created_at: normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])) ?? new Date(0).toISOString(),
    });
  }

  // ---- business usage -------------------------------------------------------
  // Legacy quota (api/app.js quota()): business-usage/<uid>/<month>.json
  // counter {count} PLUS every kept reservation
  // business-usage-res/<uid>/<month>/<id>.json {id,count,createdAt}.
  // business-campaigns/<id>.json {ownerId,businessName,customerCount,...}
  // is history of the same sends: counting it too would double-count.
  const usageByKey = new Map();
  function addBusiness(uid, month, sends, sourcePath) {
    if (!uid || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '') || !Number.isFinite(sends)) {
      warn(`business usage row skipped: ${sourcePath}`);
      skipped.business_invalid = (skipped.business_invalid ?? 0) + 1;
      return;
    }
    const key = `${uid}:${month}`;
    const existing = usageByKey.get(key);
    if (!existing) usageByKey.set(key, { legacy_uid: uid, month, sends: Math.max(0, Math.floor(sends)) });
    else existing.sends += Math.max(0, Math.floor(sends));
  }
  for (const d of byPrefix('business-usage')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const parts = d.path.split('/'); // business-usage/<uid>/<YYYY-MM>.json
    const month = asText(pick(doc, ['month']), '') || stem(d.path);
    addBusiness(
      resolveUid(pick(doc, ['userId', 'user_id', 'uid', 'ownerId']) ?? parts[1], pick(doc, ['email']), null),
      month, Number(pick(doc, ['count', 'sends', 'used', 'total'])), d.path);
  }
  for (const d of byPrefix('business-usage-res')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const parts = d.path.split('/'); // business-usage-res/<uid>/<YYYY-MM>/<id>.json
    addBusiness(resolveUid(parts[1], null, null), parts[2],
      Number(pick(doc, ['count', 'sends'])), d.path);
  }
  const campaignCount = byPrefix('business-campaigns').length;
  if (campaignCount > 0) {
    skipped.not_migrated_business_campaigns = campaignCount;
    warn(`business-campaigns/ (${campaignCount} doc(s)) not migrated as entities (no revamp table); ` +
      'usage taken from counter+reservations, letters keep is_business/template_key');
  }
  const businessUsage = [...usageByKey.values()];

  // ---- visits ----------------------------------------------------------------
  const visitByKey = new Map();
  function addVisit(day, country, region, city, count) {
    const dayStr = typeof day === 'string' ? day.slice(0, 10) : (normalizeTimestamp(day) ?? '').slice(0, 10);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(dayStr)) return;
    const c = asText(country, '') || null;
    const r = asText(region, '') || null;
    const ci = asText(city, '') || null;
    const key = `${dayStr}|${c ?? ''}|${r ?? ''}|${ci ?? ''}`;
    const existing = visitByKey.get(key);
    if (existing) existing.count += Math.max(0, Math.floor(Number(count) || 0));
    else visitByKey.set(key, { day: dayStr, country: c, region: r, city: ci, count: Math.max(0, Math.floor(Number(count) || 0)) });
  }
  for (const prefix of ['visits', 'analytics', 'locations']) {
    for (const d of byPrefix(prefix)) {
      const doc = d.json;
      if (!doc || typeof doc !== 'object') continue;
      const list = pick(doc, ['locations', 'visits', 'rows', 'entries']);
      const entries = Array.isArray(list) ? list : [doc];
      for (const entry of entries) {
        if (!entry || typeof entry !== 'object') continue;
        addVisit(
          pick(entry, ['day', 'date', 'createdAt']) ?? stem(d.path),
          pick(entry, ['country', 'countryCode']),
          pick(entry, ['region', 'state']),
          pick(entry, ['city']),
          pick(entry, ['count', 'visits', 'total']) ?? 1,
        );
      }
    }
  }
  // Real path: stats/visits/<YYYY-MM-DD>.json {day, count} (no geo).
  // stats/geo/{visitors,accounts}.json are cumulative country/region/city
  // aggregates with no per-day split: they cannot become visits rows
  // without inventing dates, so they are counted, not migrated.
  for (const d of byPrefix('stats')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    if (d.path.startsWith('stats/visits/')) {
      addVisit(pick(doc, ['day']) ?? stem(d.path), null, null, null, pick(doc, ['count']) ?? 0);
    } else if (d.path.startsWith('stats/geo/')) {
      skipped.not_migrated_stats_geo = (skipped.not_migrated_stats_geo ?? 0) + 1;
    } else {
      skipped.not_migrated_stats_other = (skipped.not_migrated_stats_other ?? 0) + 1;
    }
  }
  if (skipped.not_migrated_stats_geo) {
    warn('stats/geo/ cumulative location aggregates not migrated (no per-day split in legacy data)');
  }
  const visits = [...visitByKey.values()].filter((v) => v.count > 0);

  // ---- released usernames ------------------------------------------------------
  const releasedUsernames = [];
  for (const d of byPrefix('released-usernames')) {
    const doc = d.json && typeof d.json === 'object' ? d.json : {};
    const username = normalizeUsername(pick(doc, ['username'])) || normalizeUsername(stem(d.path));
    if (!username) { warn(`released username invalid: ${d.path}`); continue; }
    if (profilesByUsername.has(username)) {
      warn(`released username ${username} is currently claimed; hold row skipped`);
      continue;
    }
    const releasedAt = normalizeTimestamp(pick(doc, ['releasedAt', 'released_at', 'createdAt']))
      ?? new Date(0).toISOString();
    const holdUntil = normalizeTimestamp(pick(doc, ['holdUntil', 'hold_until', 'expiresAt', 'until']))
      ?? new Date(new Date(releasedAt).getTime() + 30 * 24 * 3600 * 1000).toISOString();
    releasedUsernames.push({
      username,
      // Real doc: {username, previousUid, releasedAt, holdUntil} (epoch ms).
      previous_legacy_uid: resolveUid(pick(doc, ['previousUid', 'uid', 'userId', 'previousUserId']), pick(doc, ['email']), null),
      released_at: releasedAt,
      hold_until: holdUntil,
    });
  }

  // ---- unknown / deliberately-not-migrated prefixes -------------------------
  const NOT_MIGRATED = [
    'ratelimit', // fixed-window counters
    'admin-index', // derived summary, rebuilt in revamp
    'letter-owners', // owner index, derivable from letters.ownerId
    'username-claims', 'user-claims', // transient signup/claim races
    'attempts', // per-IP name-guess lockouts
    'direct-send-res', // daily direct-send reservations (quota resets daily)
    'username-backfill', // one-time backfill marker
    'password-resets', // live reset-token hashes: must never migrate
    'push', // push/vapid.json: VAPID private key, move via server secrets only
  ];
  const KNOWN = new Set([
    'users', 'profiles', 'usernames', 'letters', 'photos', 'inbox', 'replies',
    'notifications', 'blocks', 'reports', 'push-subs', 'push-subscriptions',
    'push_subscriptions', 'business-usage', 'business-usage-res',
    'business-campaigns', 'visits', 'analytics', 'locations', 'stats',
    'released-usernames', 'tokens', 'revoked-tokens',
    ...NOT_MIGRATED,
  ]);
  const unknownCounts = {};
  for (const d of decoded) {
    if (!KNOWN.has(d.prefix)) unknownCounts[d.prefix] = (unknownCounts[d.prefix] ?? 0) + 1;
  }
  for (const [prefix, n] of Object.entries(unknownCounts)) {
    warn(`unknown legacy prefix "${prefix}/" (${n} doc(s)) not migrated — inspect before cutover`);
    skipped[`unknown_${prefix}`] = n;
  }
  for (const prefix of NOT_MIGRATED) {
    const n = byPrefix(prefix).length;
    if (n > 0) skipped[`not_migrated_${prefix}`] = n;
  }
  if (skipped.not_migrated_push) {
    warn('push/vapid.json present in export: it contains the VAPID private key. ' +
      'Treat the export file as secret; transfer the keypair via server secrets ' +
      '(NEXT_PUBLIC_VAPID_PUBLIC_KEY/VAPID_PRIVATE_KEY) or existing push subscriptions will break');
  }
  if (skipped.not_migrated_password_resets || skipped['not_migrated_password-resets']) {
    warn('password-resets/ present in export (live reset-token hashes): not migrated; treat export as secret');
  }
  for (const [field, n] of Object.entries(schemaGap)) {
    if (n > 0) {
      warn(`schema gap: ${n} letter(s) carry ${field} with no revamp column; value not migrated`);
      skipped[`schema_gap_${field}`] = n;
    }
  }
  for (const letter of letters) {
    delete letter._linkExpiresAt;
    delete letter._photosExpireAt;
    delete letter._directOnly;
    delete letter._hasDirect;
  }

  const byStr = (a, b) => String(a).localeCompare(String(b));
  profiles.sort((a, b) => byStr(a.email, b.email));
  letters.sort((a, b) => byStr(a.legacy_id, b.legacy_id));
  letterPhotos.sort((a, b) => byStr(a.letter_id, b.letter_id) || a.sort_order - b.sort_order);
  for (const photo of letterPhotos) delete photo._source;

  const result = {
    profiles,
    letters,
    letterLinks,
    letterPhotos,
    directDeliveries,
    replies,
    notifications,
    blocks,
    reports,
    pushSubscriptions,
    businessUsage,
    visits,
    releasedUsernames,
    warnings,
    skipped,
  };
  result.counts = Object.fromEntries(
    ['profiles', 'letters', 'letterLinks', 'letterPhotos', 'directDeliveries', 'replies',
     'notifications', 'blocks', 'reports', 'pushSubscriptions', 'businessUsage', 'visits',
     'releasedUsernames'].map((k) => [k, result[k].length]),
  );
  return result;
}

/** Relational table name for each transform output key (reconcile/import). */
export const TABLE_FOR_KEY = {
  profiles: 'profiles',
  letters: 'letters',
  letterLinks: 'letter_links',
  letterPhotos: 'letter_photos',
  directDeliveries: 'direct_deliveries',
  replies: 'replies',
  notifications: 'notifications',
  blocks: 'blocks',
  reports: 'reports',
  pushSubscriptions: 'push_subscriptions',
  businessUsage: 'business_usage',
  visits: 'visits',
  releasedUsernames: 'released_usernames',
};
