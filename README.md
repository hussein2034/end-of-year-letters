# End-of-Year Letters

Free mobile-first web app for animated end-of-year letters. A sender writes a
letter, adds up to five Polaroid photos with notes, and shares a personal link.
The recipient enters their name (and PIN if set) and opens it like real mail:
seal cracks, flap lifts, letter slides out (~2.5s; reduced motion respected).

Design: Figma Stage 1 (approved) — https://www.figma.com/design/fGjIRI6OiVnN5NjHtMzoFX

## Architecture
- **Frontend:** static SPA (`index.html`, `styles.css`, `app.js`), hash routes for landing / auth / dashboard / editor / privacy / admin;
  recipient personal links are path routes `/l/<token>` (old `#/l/<token>`
  links still work, and republishing never invalidates shared links).
  Visitor drafts live in localStorage; an account is required to save/publish.
- **API:** one Vercel serverless function (`api/app.js`). All authorization is
  server-side: every letter/photo request checks ownership; recipient content
  is sent only after the server verifies normalized name/nickname + PIN.
- **Storage:** Supabase private `letters_store` table via service role
  (`supabase/letters-store.sql`, RLS deny-all) when `SUPABASE_URL` +
  `SUPABASE_SERVICE_ROLE_KEY` are set; otherwise legacy Vercel Blob
  private store. NOTE 2026-12-26: Blob store `letters-private` hit the
  Hobby quota and is suspended (`limits-exceeded-suspended`), which took
  recipient links offline — Supabase env vars restore service; existing
  Blob data is inaccessible until the block lifts (~30 days / Pro). Passwords and PINs are scrypt-hashed.
  Publish tokens are 256-bit random, stored only as SHA-256 hashes.
  Recipient photo URLs are HMAC-signed and expire in 1 hour.
  5 wrong unlock tries lock a letter for 15 minutes.
- **Admin:** stats + accounts + reports view (`#/admin`) restricted to
  `ADMIN_EMAIL` (default husseinkuti2020@gmail.com) — sign up with that email
  to use it. Accounts list (`GET /api/admin/accounts`) shows display name
  (optional at signup; older accounts show email prefix, labelled no name),
  email, joined/last-active dates and letter counts (total/published/opened)
  for support/abuse — never letter content, recipient, PIN or password.
  Privacy page discloses this.
- **Analytics:** Vercel Web Analytics script (`/_vercel/insights/script.js`,
  no cookies; enable in Vercel dashboard → Analytics) plus an own aggregate
  visit counter (`POST /api/visit`, one per browser session, stores only a
  daily total in `stats/visits/` — no IP/UA/email). Admin stats
  (`GET /api/admin/stats`) aggregate visits/users/letters/reports counts only.
- **Supabase:** `supabase/schema.sql` contains the equivalent Postgres schema
  with RLS (own-rows-only) for migration to a dedicated Supabase project.

## Env vars (Vercel)
- `BLOB_READ_WRITE_TOKEN` — injected by the linked private Blob store.
- `SESSION_SECRET` — long random string (session + photo-link signing).
- `ADMIN_EMAIL` — optional override.
- `GEMINI_API_KEY` — optional, server-only; enables AI letter drafting
  (`POST /api/ai/draft`, relationship/tone/memories, rate-limited).
  Without it the endpoint returns an editable starter-template draft.
  Note: Vercel *sensitive* env values cannot be read back or copied
  between projects — re-enter the key in this project to enable AI.

## Tests
`npm test` — 29 checks: two-user isolation (read/edit/delete/publish/upload/
photo), sealed payload contains no content, wrong name/PIN, nickname unlock,
signed/forged photo links, lockout, report + admin gate, deletion.

## Limits
- No email verification / password reset yet (add before public launch).
- Letter listing scans private blobs — fine at small scale; move to the
  Supabase schema when volume grows.
- Photo upload: client compresses to max 1600px WebP q0.8 (JPEG fallback) (HEIC converted
  in-browser via lazy-loaded heic2any, MIT), multi-pick supported;
  server magic-byte type check, 8 MB post-compression cap.

## Maintenance popup + legacy Blob migration (2026-12-26)
- Maintenance mode, storage/API 5xx and network failures show a blocking
  modal popup ("Under maintenance — back soon, your letters are safe",
  Try again) over the sealed envelope (recipient) or landing (creator).
  Name/PIN submit is blocked underneath. Preview: `?maintenance_preview=1`.
- Storage errors return 503 `STORAGE_UNAVAILABLE`; a pre-Supabase link whose
  legacy Blob lookup is blocked returns 503 `OLD_LETTER_UNAVAILABLE`
  ("temporarily unavailable while we restore older letters").
  `LETTER_NOT_FOUND` is only sent after a healthy lookup truly misses.
- Legacy migration: `lib/blob-migrate.js` + `POST /api/admin/migrate-blob`
  (admin session or one-time `MIGRATION_SECRET` header; `{dryRun:true}` to
  test list/get, `{dryRun:false}` to copy). Copies every Blob pathname to
  Supabase preserving token/password/PIN hashes, never overwriting existing
  Supabase records. Recipient links also migrate on demand when Blob is
  readable. Dry-run 2026-12-26: blocked, `Vercel Blob: Failed to fetch
  blob: 403` (Hobby quota suspension, ~30 days or Pro upgrade to lift).
  Retry scheduled 2027-01-26.
