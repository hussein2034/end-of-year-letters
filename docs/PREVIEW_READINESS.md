# Preview readiness — env, push, cron, AI

Nothing here is live until Hussein supplies secrets via the secure route and
the schema (migrations 001–004) is applied to `rzoykwptulywqejitjku`.
Check status any time: `GET /api/health` (feature booleans only) or
`pnpm preview:check` locally.

## Environment (per app, Cloudflare vars vs secrets)

Public vars (safe in wrangler.jsonc / .env.example):
- `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
- `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (web only; enables push subscribe UI)
- `NEXT_PUBLIC_SITE_URL` (optional), `VAPID_SUBJECT` (`mailto:`/`https:` contact)
- `GEMINI_MODEL` (optional, default `gemini-2.0-flash`)

Server secrets (Cloudflare secrets only — never git, never chat):
- `SUPABASE_SECRET_KEY` — recipient photo signing, push fanout, photo erasure
- `VAPID_PRIVATE_KEY` — push sending; must match the public key pair.
  Rotating the pair invalidates all existing subscriptions.
- `CRON_SECRET` — bearer token for the maintenance endpoint
- `GEMINI_API_KEY` — AI drafting; without it `/api/ai/draft` returns an
  honest local template (`source:"template"`), never a fake AI result.
  The route requires login, rate-limits to 10 drafts/min/user (per
  instance), and times Gemini out at 20s with template fallback.
- `DATABASE_URL` — migrations/admin tooling only, not used by the apps.

Feature degradation is honest by design: every missing secret turns its
feature off with a visible notice instead of failing silently.

## Push fanout

- Subscribe: Profile (service worker + `push_subscriptions` row). iPhone:
  Add to Home Screen first, open the installed app, then enable.
- Send: `lib/server/push-core.mjs` — RFC 8291 `aes128gcm` + RFC 8292 VAPID
  on WebCrypto (Workers-compatible, no Node-only dependency). Payloads are
  content-free; anonymous direct letters reveal no sender identity.
- Queue: notifications get `push_sent_at/push_claimed_at/push_attempts`
  (migration 004). `claim_notifications_for_push` (service-role only,
  SKIP LOCKED) hands each notification to exactly one runner; attempts cap
  at 5; dead subscriptions (404/410) are pruned.
- Triggers: client calls `POST /api/push/dispatch` (login required) right
  after a direct send/open for near-instant delivery; cron is the backstop
  for replies and anything missed.

## Photo erasure cron

`POST /api/cron/maintenance` with `Authorization: Bearer <CRON_SECRET>`
runs both jobs: mark photos erased 24h after first open
(`erase_expired_letter_photos`), delete the storage objects, stamp
`storage_deleted_at` (migration 004) — deletion retries every run until
stamped, so a storage failure cannot strand an object. Letter text stays.
Then push fanout for anything pending.

Schedule it every 5–15 minutes from any external scheduler (Cloudflare
Cron Trigger on a small dedicated Worker, Supabase pg_cron + pg_net with
the secret in Vault, or an uptime pinger with a custom header). The
OpenNext app Worker itself does not declare a cron trigger, because it
exports only a fetch handler — adding `triggers.crons` to its
wrangler.jsonc without a scheduled handler would fail at runtime.

## Preview checklist (once secrets + schema land)

1. Apply migrations 001→004 in order; grant admin role; rotate DB password.
2. Set Cloudflare vars/secrets for web + admin separately; deploy previews.
3. `GET /api/health` on web preview: all features true, no problems.
4. Real-device push test: subscribe on Android Chrome + installed iPhone
   PWA, send a direct letter from a second account, confirm arrival;
   repeat anonymous and confirm no sender identity shows.
5. Photo test: open a letter with photos, backdate `opened_at` >24h in a
   test row, run maintenance, confirm object gone + letter text intact.
6. AI test with and without `GEMINI_API_KEY` (gemini vs honest template).
7. Only then: data migration dry-run on a real export + reconciliation.
   Merge gate (docs/MERGE_GATE.md) stays closed until all of it passes
   and Hussein approves.

## Preview deploy attempt — 2026-12-30 (revamp only)

- Cloudflare account: browser sign-in via GitHub done, **email
  verification still pending**. Browser sign-in does not authenticate the
  Wrangler CLI on this machine: `wrangler whoami` → "You are not
  authenticated. Please run `wrangler login`."
- Verified locally with public vars only (no secrets): OpenNext Cloudflare
  build succeeds for **both** `apps/web` (23 routes) and `apps/admin`;
  `.open-next/worker.js` produced for each. Note: `pnpm` is not on PATH
  here, so the build was run with a local shim delegating to npm; in CI /
  a normal dev machine use real pnpm.
- `wrangler deploy --temporary` (temporary preview account, no secrets)
  was attempted for web and failed at the proof-of-work fetch
  ("fetch failed", proxy environment) — no Worker was deployed.
- To deploy real previews once email is verified, either:
  1. Connect the GitHub repo in the Cloudflare dashboard (Workers Builds)
     with root directories `apps/web` and `apps/admin`, build command
     `pnpm install && pnpm --filter <app> exec opennextjs-cloudflare build`,
     deploy command `pnpm --filter <app> exec wrangler deploy`, branch
     `revamp` only; or
  2. Run `wrangler login` on a machine with the verified account, then
     `pnpm --filter web deploy` / `pnpm --filter admin deploy`.
  Set the public vars from `wrangler.jsonc`; add server secrets via
  Cloudflare secrets only (see table above). Schema migrations 001–004
  are still unapplied, so previews will show the honest setup notice
  until then. Main/production untouched; merge gate stays closed.
