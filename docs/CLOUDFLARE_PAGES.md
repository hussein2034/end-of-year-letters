# Cloudflare Pages adaptation (revamp only, main untouched)

## Evaluation
- `@cloudflare/next-on-pages`: deprecated/archived upstream; peer range
  `next >=14.3.0 && <=15.5.2` (installed 15.5.31), edge-runtime-only.
  Downgrading Next to fit a deprecated adapter is rejected.
- Static export (`output:'export'`): works for web (mostly client pages +
  Supabase browser client/RLS). Loses Next server routes/middleware; those
  move to Pages Functions (`apps/web/functions/`) incrementally.
- Workers/OpenNext: full SSR/API, already built — kept as fallback, not deleted.

## Web (letters-web Pages project)
- Root directory: `apps/web`
- Build command: `pnpm install && pnpm --filter web pages:build`
  (monorepo root install; if Pages root is apps/web use `node ../../scripts/pages-build.mjs web` after install)
- Build output directory: `out`
- Production branch: `main`; Preview include: `revamp` only (already set)
- Env vars (Production + Preview): NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (also in apps/web/wrangler.toml)
- Dynamic recipient/profile links: static placeholder + `public/_redirects`
  rewrites `/l/* -> /l/_/`, `/u/* -> /u/_/`; pages read the real token/username
  from the URL path. Verify on preview before relying on it.
- Server features ported to Pages Functions (`apps/web/functions/`, env via
  `context.env`, shared pure cores in `lib/server/*.mjs`; the Next/Workers
  routes under `app/api` + `app/auth` are unchanged):
  `GET /api/health`, `POST /api/ai/draft`, `POST /api/letter-photos`,
  `POST /api/push/dispatch`, `POST /api/cron/maintenance`,
  `GET /auth/callback` (PKCE exchange, session cookies set on the redirect).
  Auth is the same cookie-based `@supabase/ssr` session as the Next routes.
- Pages env for those Functions (names only; set per environment —
  Production and Preview separately — in the Pages project settings;
  secrets as encrypted secrets, never in git/wrangler.toml):
  - Vars: NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
    NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_SUBJECT, GEMINI_MODEL (optional)
  - Secrets: SUPABASE_SECRET_KEY (photo signing, push fanout, photo
    erasure), VAPID_PRIVATE_KEY (push sending), CRON_SECRET (maintenance
    endpoint), GEMINI_API_KEY (AI drafting)
  - Missing secrets degrade exactly like the Next routes: AI returns an
    honest `source:"template"` draft, photo signing returns empty `urls`
    with a notice, push fanout reports `skipped`, cron refuses everything
    without CRON_SECRET. `GET /api/health` shows feature booleans only.

## Cron on Pages (gap — external scheduler required)
Pages Functions have **no scheduled/cron trigger** (that is a Workers
feature), so `POST /api/cron/maintenance` never runs by itself on Pages.
Schedule an external caller every 5–15 minutes with header
`Authorization: Bearer <CRON_SECRET>`: a small dedicated Worker with a Cron
Trigger that fetches the Pages URL, Supabase pg_cron + pg_net (secret in
Vault), or an uptime pinger supporting custom headers. Until one exists,
photo erasure and the push backstop do not run on Pages (immediate push
dispatch after direct send/open still works); production (Vercel main)
unaffected.

## Admin (letters-admin Pages project) — client app + RLS
Admin is now a client app, so the static export drops no data guard:
- Every page runs `useAdminGuard` (`apps/admin/lib/auth.ts`):
  `auth.getUser()` + a `user_roles` row with `role='admin'`; signed-out
  visitors redirect to `/login?next=…`, signed-in non-admins to `/denied`,
  and no data query runs until the check passes.
- The browser client holds ONLY the publishable key. Data access is bound
  by Postgres RLS: admin views (`admin_account_summary`,
  `admin_overview_stats`, `admin_locations`) are `security_invoker`, table
  policies key off `is_admin()` (migrations 001-002), so a non-admin sees
  at most their own rows even if they bypass the UI.
- Report resolve/dismiss/reopen is a client `update` re-verifying the
  admin role first; `admin_all_reports` RLS + the `update(status)` grant
  enforce it (zero rows matched = error surfaced, not silent success).
- Accounts CSV export is generated client-side after the same re-check
  (batched, 50k cap, no letter content). The old server action, export
  route handler and cookie server client are deleted.
- `middleware.ts` remains for Workers/OpenNext builds only;
  `scripts/pages-build.mjs admin` moves it aside for the export and
  restores it afterwards (even on failure).

Exact Pages settings (letters-admin project):
- Root directory: `apps/admin`
- Build command: `pnpm install && pnpm --filter admin pages:build`
  (monorepo root install; if Pages root is apps/admin use
  `node ../../scripts/pages-build.mjs admin` after install)
- Build output directory: `out`
- Production branch: `main`; Preview include: `revamp` only
  (preview URL: revamp.letters-admin.pages.dev)
- Env vars (Production + Preview): NEXT_PUBLIC_SUPABASE_URL,
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY — publishable key only, never a
  secret/service key or database URL in this project.
- Prerequisite: migrations 001-002 applied and the admin granted in
  `user_roles`; until then pages render the setup notice / denied screen.

## Verify preview
Next revamp push triggers Pages preview builds (revamp.letters-web.pages.dev,
revamp.letters-admin.pages.dev).
Check web: home, login, /l/<test-token>, /u/<username>, /api/health (Function:
feature booleans match the env actually set), AI draft (template notice
without GEMINI_API_KEY; login required), recipient photos (notice without
SUPABASE_SECRET_KEY), push dispatch after a direct send, email-confirm /
password-reset link landing on /auth/callback, and cron maintenance called
manually with the bearer secret (401 without it).
Check admin: signed-out visit redirects to /login; non-admin account lands
on /denied and sees no other accounts; admin sees overview/accounts/letters/
reports/locations/audit, can resolve a report and export the accounts CSV.
