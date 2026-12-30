# Merge gate — revamp -> main
Merge ONLY when ALL true + Hussein explicit approval:
[ ] Feature parity vs FEATURE_INVENTORY verified live on preview (real UI, phone width, recipient link, second account)
[ ] Schema applied to rzoykwptulywqejitjku (202612300001 + 202612300002), RLS tested per role, admin role server-verified
[ ] Backup verified restorable; migration dry-run + reconciliation zero critical discrepancies; old links open
[ ] Auth migration: scrypt hashes cannot be assumed importable into Supabase Auth — verify supported import, else forced password-reset flow communicated
[ ] Cloudflare Workers previews for web+admin pass; domains confirmed (do not invent); secrets in Cloudflare, DB password rotated
[ ] Peak period over; cutover plan + rollback (Vercel main retained) approved
Until then: main untouched, no production cutover, revamp branch only. Keep revamp updated from main regularly to stay mergeable; resolve conflicts on revamp, never force main.

## Progress toward the gate (2026-12-30)
Done in code only — none of the boxes above can be ticked yet:
- Admin app feature-complete in source (guarded overview/accounts+CSV/letters/reports/locations/audit, setup notice when schema missing). Typechecks clean (`tsc --noEmit`); not built/deployed.
- Migration 202612300002 written (RPCs, RLS, storage, admin views). Not applied; no live RLS/RPC test has run.
- Migration scripts implemented (export manifest/checksums, defensive transform, dry-run/apply import, reconcile) with passing synthetic unit tests (`node --test tests/transform.test.mjs`). No real export, dry-run against real data, or reconciliation has happened; transform aliases must be checked against the real export.
- Still open: signed photo URLs + anon-RPC rate limiting in web, photo-erasure cron, block/anonymous enforcement on direct send, verified domain for resets, Blob legacy recovery (2027-01-25/26).

## Status 2026-12-30 (revamp increment 2)
- Web + admin feature-complete code vs FEATURE_INVENTORY; pnpm install, typecheck (web+admin), production builds (web 20 routes, admin 10 routes), transform tests 8/8, local runtime smoke (web 200, admin auth redirect, login 200) all pass.
- Migrations 001-003 ready, NOT applied: no DB password/secret key available in secure env; profiles table confirmed absent via REST probe. Apply in order, rotate DB password, grant admin role, then RLS/RPC live tests.
- Migration scripts dry-run verified on synthetic export only; real legacy export + backup restore test still required. Blob-era data locked until 2027-01-25.
- Cloudflare: wrangler/OpenNext config ready, NOT deployed: wrangler not authenticated on this machine. No domains invented.
- Remaining gaps: push fan-out server (VAPID private), photo-erasure cron object deletion, recipient photo signing needs SUPABASE_SECRET_KEY, AI needs GEMINI_API_KEY (template fallback), password migration scrypt->Supabase Auth unverified (reset flow needs verified domain).
