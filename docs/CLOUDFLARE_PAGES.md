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
- Not yet ported to Functions: AI draft, push dispatch, cron maintenance,
  letter-photo signing, auth callback (client exchange). Until ported those
  features degrade on Pages preview only; production (Vercel main) unaffected.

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
Check web: home, login, /l/<test-token>, /u/<username>, /api/health (Function).
Check admin: signed-out visit redirects to /login; non-admin account lands
on /denied and sees no other accounts; admin sees overview/accounts/letters/
reports/locations/audit, can resolve a report and export the accounts CSV.
