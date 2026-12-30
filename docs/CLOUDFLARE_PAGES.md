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

## Admin (letters-admin Pages project) — blocked honestly
Admin pages are server components using cookies + server admin-role guard.
Static export would remove that guard, so `pages:build` refuses for admin.
Options: (1) rewrite admin as client app relying on RLS `is_admin()` policies
+ admin summary views (grant select to authenticated, policies enforce), or
(2) Pages Functions API + static shell, or (3) keep admin on Workers.
Do not deploy a guard-less admin preview with real data.

## Verify preview
Next revamp push triggers Pages preview builds (revamp.letters-web.pages.dev).
Check: home, login, /l/<test-token>, /u/<username>, /api/health (Function).
