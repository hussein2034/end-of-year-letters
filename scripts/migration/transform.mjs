// Pure mapping: legacy letters_store JSON documents -> relational rows.
//
// Legacy shapes are only partially known (see docs/AUDIT.md), so every field
// lookup is defensive: several aliases are tried, unknown/invalid values are
// skipped with a warning, and nothing here touches the network or the disk.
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
  draft: 'draft', published: 'published', live: 'published', sent: 'published',
  revoked: 'revoked', unpublished: 'revoked', archived: 'archived', deleted: 'archived',
};
const DELIVERY_STATES = {
  pending: 'pending', new: 'pending', accepted: 'accepted', opened: 'opened',
  read: 'opened', blocked: 'blocked', declined: 'blocked', rejected: 'blocked',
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
    if (profile.email) profilesByEmail.set(profile.email, profile);
    return profile;
  }

  function profileFields(doc) {
    return {
      email: pick(doc, ['email', 'emailAddress']),
      display_name: pick(doc, ['displayName', 'display_name', 'name', 'fullName']) ?? null,
      username: pick(doc, ['username', 'handle']),
      bio: asText(pick(doc, ['bio', 'about']), ''),
      visibility: pick(doc, ['visibility']) === 'private' || doc?.isPrivate === true ? 'private' : 'public',
      allow_direct_letters: asBool(pick(doc, ['allowDirectLetters', 'allow_direct_letters', 'directLetters']), true),
      allow_anonymous_direct: asBool(
        pick(doc, ['allowAnonymousDirect', 'allow_anonymous_direct', 'allowAnonymous', 'anonymousDirect']), true),
      direct_from: asText(pick(doc, ['directFrom', 'direct_from']), 'everyone'),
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
    const profile = (uid && profilesByUid.get(uid)) || (email && profilesByEmail.get(email)) || null;
    if (!username || !profile) {
      warn(`username doc could not be assigned: ${d.path}`);
      skipped.username_unassigned = (skipped.username_unassigned ?? 0) + 1;
      continue;
    }
    if (!profile.username) {
      const holder = profilesByUsername.get(username);
      if (holder && holder !== profile) warn(`username ${username} already held; ignoring ${d.path}`);
      else { profile.username = username; profilesByUsername.set(username, profile); }
    }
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
    const byUid = uid && profilesByUid.get(String(uid));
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
  const photoKeys = new Set();

  function addPhoto(letter, photo, sourcePath) {
    const legacyPath = photo.legacy_path || null;
    const key = legacyPath || `${letter.legacy_id}:${photo.sort_order}:${photo.caption ?? ''}`;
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
    const message = asText(pick(doc, ['message', 'body', 'text', 'content']), '').trim();
    if (!message) { warn(`reply without message skipped: ${sourcePath}`); return; }
    const legacyKey = asText(pick(doc, ['id', '_id']), '') || `${letter.legacy_id}:${indexHint}:${sha256Hex(message).slice(0, 12)}`;
    replies.push({
      id: deterministicUuid('reply', legacyKey),
      letter_id: letter.id,
      sender_name: pick(doc, ['senderName', 'sender_name', 'name', 'from']) ?? null,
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

    const letter = {
      id: deterministicUuid('letter', legacyId),
      legacy_id: legacyId,
      owner_legacy_uid: ownerUid,
      recipient_name: asText(pick(doc, ['recipientName', 'recipient_name', 'to', 'recipient', 'name']), '').trim() || 'Friend',
      message: asText(pick(doc, ['message', 'body', 'text', 'content']), ''),
      opening_style: openingStyle,
      status,
      is_business: asBool(pick(doc, ['isBusiness', 'is_business', 'business']), false),
      template_key: pick(doc, ['templateKey', 'template_key', 'template']) ?? null,
      opened_at: normalizeTimestamp(pick(doc, ['openedAt', 'opened_at', 'firstOpenedAt'])),
      created_at: createdAt,
      updated_at: normalizeTimestamp(pick(doc, ['updatedAt', 'updated_at'])) ?? createdAt,
    };
    if (!letter.recipient_name || letter.recipient_name === 'Friend') {
      warn(`letter ${legacyId} missing recipient name; defaulted (${d.path})`);
    }
    letters.push(letter);
    lettersByLegacyId.set(legacyId, letter);

    const hash = tokenHashFrom(doc);
    if (hash) {
      if (seenTokenHashes.has(hash)) {
        warn(`duplicate token hash for letter ${legacyId}; link skipped`);
        skipped.duplicate_token = (skipped.duplicate_token ?? 0) + 1;
      } else {
        seenTokenHashes.add(hash);
        letterLinks.push({
          id: deterministicUuid('letter_link', hash),
          letter_id: letter.id,
          token_hash: hash,
          expires_at: normalizeTimestamp(pick(doc, ['expiresAt', 'expires_at', 'linkExpiresAt', 'expiry'])),
          revoked_at: normalizeTimestamp(pick(doc, ['revokedAt', 'revoked_at'])),
          created_at: normalizeTimestamp(pick(doc, ['publishedAt', 'published_at'])) ?? createdAt,
        });
      }
    } else if (status === 'published') {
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
          mime: pick(ph, ['mime', 'contentType', 'type']) ?? null,
          size_bytes: Number(pick(ph, ['size', 'sizeBytes', 'size_bytes'])) || null,
          caption: pick(ph, ['caption', 'title']) ?? '',
          note: pick(ph, ['note', 'description']) ?? '',
          sort_order: Number(pick(ph, ['sortOrder', 'sort_order', 'order'])) || i,
          erased_at: normalizeTimestamp(pick(ph, ['erasedAt', 'erased_at']))
            ?? (asBool(pick(ph, ['erased']), false) ? letter.opened_at : null),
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
    const recipientUid = resolveUid(
      pick(doc, ['recipientId', 'recipient_id', 'userId', 'uid']) ?? (parts.length >= 3 ? parts[1] : null),
      pick(doc, ['recipientEmail']),
      pick(doc, ['recipientUsername']),
    );
    addDelivery(letter, recipientUid, doc, d.path);
  }

  for (const d of byPrefix('replies')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const letter = lettersByLegacyId.get(asText(pick(doc, ['letterId', 'letter_id']), ''));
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
    const blocker = resolveUid(
      pick(doc, ['blockerId', 'blocker_id', 'userId', 'uid']) ?? (parts.length >= 2 ? stem(d.path) : null),
      pick(doc, ['blockerEmail']), null);
    const list = pick(doc, ['blocked', 'blockedIds', 'blocks']);
    if (Array.isArray(list)) {
      for (const entry of list) {
        const blockedUid = typeof entry === 'string'
          ? resolveUid(entry, entry, entry)
          : resolveUid(pick(entry, ['id', 'uid', 'userId']), pick(entry, ['email']), pick(entry, ['username']));
        addBlock(blocker, blockedUid, normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])), d.path);
      }
    } else {
      const blockedUid = resolveUid(
        pick(doc, ['blockedId', 'blocked_id', 'targetId']), pick(doc, ['blockedEmail']), pick(doc, ['blockedUsername']));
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
  for (const d of [...byPrefix('push-subscriptions'), ...byPrefix('push_subscriptions'), ...byPrefix('push')]) {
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
  const usageByKey = new Map(); // key -> {legacy_uid, month, sends, source:'usage'|'campaign'}
  function addBusiness(uid, month, sends, source, sourcePath) {
    if (!uid || !/^\d{4}-(0[1-9]|1[0-2])$/.test(month ?? '') || !Number.isFinite(sends)) {
      warn(`business usage row skipped: ${sourcePath}`);
      skipped.business_invalid = (skipped.business_invalid ?? 0) + 1;
      return;
    }
    const key = `${uid}:${month}`;
    const existing = usageByKey.get(key);
    if (!existing) usageByKey.set(key, { legacy_uid: uid, month, sends: Math.max(0, Math.floor(sends)), source });
    else if (source === 'campaign' && existing.source === 'campaign') existing.sends += Math.max(0, Math.floor(sends));
    else existing.sends = Math.max(existing.sends, Math.floor(sends)); // usage counters: take max, never double-count
  }
  for (const prefix of ['business-usage', 'business_usage', 'business']) {
    for (const d of byPrefix(prefix)) {
      const doc = d.json;
      if (!doc || typeof doc !== 'object') continue;
      const month = asText(pick(doc, ['month']), '')
        || (normalizeTimestamp(pick(doc, ['createdAt', 'created_at'])) ?? '').slice(0, 7);
      addBusiness(
        resolveUid(pick(doc, ['userId', 'user_id', 'uid', 'ownerId']), pick(doc, ['email']), null),
        month, Number(pick(doc, ['sends', 'count', 'used', 'total'])), 'usage', d.path);
    }
  }
  for (const d of byPrefix('business-campaigns')) {
    const doc = d.json;
    if (!doc || typeof doc !== 'object') continue;
    const month = asText(pick(doc, ['month']), '')
      || (normalizeTimestamp(pick(doc, ['sentAt', 'createdAt', 'created_at'])) ?? '').slice(0, 7);
    const recipients = pick(doc, ['recipients', 'recipientIds', 'sentTo']);
    const sends = Number(pick(doc, ['sends', 'sent', 'count']))
      || (Array.isArray(recipients) ? recipients.length : 0);
    addBusiness(
      resolveUid(pick(doc, ['ownerId', 'userId', 'user_id', 'uid']), pick(doc, ['email']), null),
      month, sends, 'campaign', d.path);
  }
  const businessUsage = [...usageByKey.values()].map(({ source, ...row }) => row);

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
      previous_legacy_uid: resolveUid(pick(doc, ['uid', 'userId', 'previousUserId']), pick(doc, ['email']), null),
      released_at: releasedAt,
      hold_until: holdUntil,
    });
  }

  // ---- unknown prefixes ---------------------------------------------------------
  const KNOWN = new Set([
    'users', 'profiles', 'usernames', 'letters', 'photos', 'inbox', 'replies',
    'notifications', 'blocks', 'reports', 'push-subscriptions', 'push_subscriptions',
    'push', 'business-usage', 'business_usage', 'business', 'business-campaigns',
    'visits', 'analytics', 'locations', 'released-usernames',
    'ratelimit', 'admin-index', // known legacy operational data: deliberately not migrated
  ]);
  const unknownCounts = {};
  for (const d of decoded) {
    if (!KNOWN.has(d.prefix)) unknownCounts[d.prefix] = (unknownCounts[d.prefix] ?? 0) + 1;
  }
  for (const [prefix, n] of Object.entries(unknownCounts)) {
    warn(`unknown legacy prefix "${prefix}/" (${n} doc(s)) not migrated — inspect before cutover`);
    skipped[`unknown_${prefix}`] = n;
  }
  for (const prefix of ['ratelimit', 'admin-index']) {
    const n = byPrefix(prefix).length;
    if (n > 0) skipped[`not_migrated_${prefix}`] = n;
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
