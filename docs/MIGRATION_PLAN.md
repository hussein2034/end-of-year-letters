# Migration plan
Status 2026-12-30 (updated): schema migrations 001–004 **applied** to new project
`rzoykwptulywqejitjku`. Legacy `letters_store` (iconic-kreation project
`xbtmjzxntwhgdunojifd`): 6,365 rows, ~131 MB `body_b64`. Transform verified
against the real legacy code (`~/workspace/letters-app/api/app.js`,
`lib/store.js`, `lib/push.js`, `lib/admin-index.js`) and fixed; real-shape
fixture test added (`tests/transform.test.mjs`, 9 tests). **No export file
exists locally yet, no data migrated, production main untouched.** No
credentials are available in this workspace (no env vars, no `.env*`, no
`supabase`/`psql`/`pg_dump` CLI, no `pg` driver) — see Blockers.

## Export route (preferred: direct Postgres, no manual chunks)

The dashboard SQL editor caps exports at 100 rows, and
`LETTERS_STORE_SECRET` in Vercel is sensitive/write-only (cannot be read
back), so neither the editor nor the app's `letters_store_op` RPC can
produce the export. Use the session pooler instead — one command, streamed,
single read-only snapshot:

1. Browser/dashboard (parent): legacy project → **Connect → Session
   pooler** → copy the exact host (`aws-<index>-<region>.pooler.supabase.com`,
   port 5432, user `postgres.xbtmjzxntwhgdunojifd`). The host index/region
   cannot be derived from the project ref; do not guess it. Direct
   `db.<ref>.supabase.co:5432` is IPv6-only on most plans.
2. Database password: the one in the directive PDF is exposed. Use it for
   this pull only, then reset it (Dashboard → Settings → Database →
   Reset database password). Resetting does not affect the app's REST/RPC
   keys. Never put the password/URL in chat or in a repo file.
3. Shell (env only):
   ```
   npm install --prefix /tmp/letters-pg pg
   PG_MODULE=/tmp/letters-pg/node_modules/pg/lib/index.js \
   LEGACY_DB_URL='postgresql://postgres.xbtmjzxntwhgdunojifd:<db-password>@aws-<index>-<region>.pooler.supabase.com:5432/postgres?sslmode=require' \
     node scripts/migration/pull-legacy-postgres.mjs \
       --out migration-output/legacy-export.json
   ```
   `pull-legacy-postgres.mjs` runs `BEGIN … REPEATABLE READ READ ONLY`,
   checks `count(*)`/`sum(length(body_b64))` against what it wrote, keyset-
   paginates by `path`, streams JSON to a mode-600 file. Expect 6,365 rows
   (live count may have grown) and ~175 MB of JSON. Re-running is safe.
4. Validate + checksum: `node scripts/migration/export-legacy.mjs --input
   migration-output/legacy-export.json` → manifest (paths/sizes/sha256
   only). The export itself contains secret-bearing docs (`users/`
   passHash, `push/vapid.json` private key, `password-resets/`): keep it in
   gitignored `migration-output/`, never share/commit, delete after import
   + reconcile.

Fallbacks (only if the pooler route is blocked): (a) Supabase CLI
`supabase db dump --data-only` — needs CLI install + Docker + access token
(`SUPABASE_ACCESS_TOKEN`) or `--db-url`, produces SQL COPY text that then
needs conversion to the JSON row shape; strictly worse here. (b) Chunked
SQL-editor `json_agg` downloads — 64+ manual chunks at the 100-row cap;
last resort. (c) PostgREST with the legacy project's service-role/secret
key, paginated by `path` — works, but that key is shared with the
iconic-kreation site, so rotating it afterwards has a wider blast radius
than resetting the DB password.

## Verified legacy shapes (letters_store path → doc)

`body_b64` is base64 of UTF-8 JSON for every prefix except `photos/`
(binary image). Timestamps are epoch **milliseconds**. Table columns:
`path` PK, `body_b64`, `content_type`, `updated_at`; RLS on, no policies.

| Prefix | Shape | Transform |
|---|---|---|
| `users/<sha256(email)>.json` | `{id,email,displayName,passHash,tokenVersion,createdAt,lastActiveAt}` | profiles (passHash never copied) |
| `profiles/<uid>.json` | `{uid,username,displayName,bio,visibility,allowDirectLetters,allowAnonymousDirectLetters,directFrom,createdAt,updatedAt}` | merged into profiles |
| `usernames/<name>.json` | `{username,uid,claimedAt}` | canonical username (beats stale profile field) |
| `released-usernames/<name>.json` | `{username,previousUid,releasedAt,holdUntil}` | released_usernames |
| `letters/<id>.json` | `{id,ownerId,status:draft\|ready\|opened,recipient,nicknames,greeting,body,signature,senderName,openingStyle,replyEnabled,photos[],tokenHash,tokenHashes[≤5],linkExpiresAt,business\|null,directDeliveries[],nonPublishable?,openedAt,createdAt,updatedAt}` | letters; ready/opened→published; message = greeting+body+signature composed |
| `tokens/<tokenHash>.json` | `{letterId}` | letter_links (authoritative live set) |
| `revoked-tokens/<tokenHash>.json` | `{revokedAt}` | link revoked_at tombstone |
| `photos/<letterId>/<photoId>.<ext>` | binary | letter_photos blob upload |
| `inbox/<recipientUid>/<itemId>.json` | `{id,letterId,fromUid,anonymous,toUid,toUsername,state:pending\|accepted\|blocked\|reported,createdAt,openedAt?}` | direct_deliveries (reported→blocked) |
| `replies/<letterId>/<id>.json` | `{id,letterId,ownerId,fromName,greeting,body,signature,createdAt,readAt}` | replies |
| `notifications/<uid>/<id>.json` | `{id,read,createdAt,kind,inboxId,anonymous,text,…}` | notifications (doc kept in payload) |
| `blocks/<blockerUid>/<blockedUid>.json` | `{id,uid,blockedUid,anonymous,createdAt}` | blocks |
| `reports/<id>.json` | `{id,letterId,reason,createdAt}` (+direct variant) | reports |
| `push-subs/<uid>/<sha(endpoint)>.json` | `{endpoint,keys:{p256dh,auth},createdAt}` | push_subscriptions |
| `business-usage/<uid>/<month>.json` + `business-usage-res/<uid>/<month>/<id>.json` | `{count}` / `{id,count,createdAt}` | business_usage = counter + Σ reservations (legacy quota formula) |
| `business-campaigns/<id>.json` | `{id,ownerId,businessName,customerCount,createdAt}` | not migrated (no table; would double-count usage) |
| `stats/visits/<day>.json` | `{day,count}` | visits (no geo) |
| `stats/geo/*.json` | cumulative `{total,countries,regions,cities}` | not migrated (no per-day split) |
| not migrated | `ratelimit/`, `admin-index/`, `letter-owners/`, `username-claims/`, `user-claims/`, `attempts/`, `direct-send-res/`, `username-backfill/`, `password-resets/` (live reset hashes), `push/vapid.json` (VAPID private key) | counted in dry-run `skipped` |

Fixes made 2026-12-30 (previously broken against real shapes): letter
status ready/opened→published (was: draft, links would not open);
`tokenHashes[]` + `tokens/`/`revoked-tokens/` merged (was: unknown prefix,
only latest link kept); `allowAnonymousDirectLetters` honoured (was:
opt-outs reset to true); `blocks` `blockedUid`+path (was: all dropped);
`push-subs/` (was: all dropped); business usage from counter+reservations
with uid/month from path (was: campaigns, 0/wrong); `stats/visits/` (was:
all visits lost); released `previousUid`; reply `fromName` +
greeting/signature composed; letter greeting/signature composed into
`message`; business object → `is_business`/`template_key`; canonical
`usernames/` wins over stale profile field; duplicate-email uid aliases;
erased/expired photos keep metadata, blob never re-uploaded.

## Import / reconcile

1. Dry-run (no network): `node scripts/migration/import-legacy.mjs --input
   migration-output/legacy-export.json --manifest
   migration-output/manifest.json`. Inspect every warning + `skipped`
   (unknown prefixes, orphan letters, schema gaps) before `--apply`.
2. Apply (new project only; secret key via env, never committed):
   `SUPABASE_URL=https://rzoykwptulywqejitjku.supabase.co
   SUPABASE_SECRET_KEY=… node scripts/migration/import-legacy.mjs --input
   … --manifest … --apply`. Creates/finds Auth users (email confirmed, no
   password — legacy scrypt hashes are not imported; users reset via email,
   which needs a verified domain), idempotent upserts, photo blobs to the
   private `letter-photos` bucket under `<owner-uuid>/<letter-id>/…`.
   Never deletes; re-running converges.
3. Reconcile: `SUPABASE_URL=… SUPABASE_SECRET_KEY=… node
   scripts/verification/reconcile.mjs --input … --manifest … --from-rest`.
   Zero critical mismatches required, plus spot-check: an old `/l/<token>`
   link opens (incl. an older rotated link), a direct letter opens, photo
   signed URL, RLS as anon/authenticated/admin.
4. Cutover (approved, post-peak): write freeze or delta re-pull (re-run
   pull + import; idempotent), final reconcile, domain switch, monitor,
   Vercel rollback retained, old store read-only. Delete the export file
   and reset the legacy DB password.

## Blockers / open items

- **Export credentials (the blocker):** nothing usable is in this
  workspace. Parent/browser must supply, via env only: the session-pooler
  host (dashboard Connect) + legacy DB password for the pull; then the
  **new** project's `SUPABASE_SECRET_KEY` for import/reconcile. Names only
  here; values never in chat/files.
- **VAPID keypair:** existing push subscriptions are bound to the keypair
  in `push/vapid.json`. Transfer it via server secrets
  (`NEXT_PUBLIC_VAPID_PUBLIC_KEY` = base64url raw public point,
  `VAPID_PRIVATE_KEY` = base64url private scalar `d`, `VAPID_SUBJECT`) or
  every migrated subscription breaks. Do not print it.
- **Schema gaps (counted in dry-run, not silently dropped):** letter
  `nicknames` (recipient name-check in revamp only accepts
  `recipient_name`), `senderName`, `replyEnabled=false`, business name/
  brandColor, campaign history, cumulative geo stats, reply `readAt`.
  Decide: add columns (migration 005) or accept the loss before cutover.
- **Passwords:** no scrypt import; reset-email delivery needs a verified
  domain (still missing). Users cannot log in to the revamp until then.
- **Duplicate deliveries:** revamp unique index is one delivery per
  (letter, recipient); legacy resends merge (most-advanced state kept,
  counted as `delivery_duplicate_merged`).
- Blob-era data (pre-Supabase letters/photos) still locked until
  2027-01-25/26; a second delta import will be needed for anything
  recovered then.
