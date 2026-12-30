# End-of-Year Letters — Revamp (branch: revamp)
Monorepo: apps/web + apps/admin (Next.js, TypeScript, Tailwind), shared packages, Supabase relational backend, Cloudflare Workers.
**Production main (Vercel) stays live. Do NOT merge revamp into main until: revamp fully functional, users/data migrated and reconciled, and Hussein approves.** See docs/MERGE_GATE.md.
Peak 30-31 Dec: no cutover.

## Status (2026-12-30)
Implemented in code, **not yet applied to Supabase, not built/deployed (admin typecheck passes)**:
- `apps/admin`: login (password toggle), server-side admin guard (`auth.getUser()` + `user_roles` role=admin, denied page otherwise), overview counts, accounts (paginated search + CSV export route), letters oversight (metadata only, no message bodies), reports (resolve/dismiss/reopen), locations (aggregate), audit log. Renders a setup notice when the schema/env is missing.
- `supabase/migrations/202612300001` (schema) + `202612300002` (security-definer RPCs `open_letter`/`reply_to_letter`/`report_letter`/`search_profiles`/`record_visit`/`claim_username`/`release_username`/business quota, RLS tightening, private `letter-photos` storage bucket + owner-folder policies, admin views, indexes, updated_at/audit triggers). Target project only: `rzoykwptulywqejitjku`.
- `scripts/migration/`: `export-legacy.mjs` (validate + checksum manifest), `transform.mjs` (pure, defensive legacy-JSON → relational mapping), `import-legacy.mjs` (dry-run default; `--apply` = Auth Admin API + idempotent PostgREST upserts, never deletes). `scripts/verification/reconcile.mjs` (expected vs actual counts, duplicate legacy-id scan). Unit tests: `node --test tests/transform.test.mjs` (synthetic fixtures only).
- No secrets are committed; server secrets (`SUPABASE_SECRET_KEY`, `DATABASE_URL`) belong in Cloudflare secrets / local env only.

Known gaps before this can be called working: migrations unapplied and RLS/RPCs untested against a live project; admin typechecks clean (`tsc --noEmit`) but neither app is built/deployed; web must mint signed photo URLs server-side after `open_letter` and rate-limit the anon RPCs; photo-erasure cron and direct-send/block enforcement still need wiring; legacy export not yet produced, so transform field aliases are defensive guesses until checked against a real (private) export. See docs/MIGRATION_PLAN.md and docs/MERGE_GATE.md.

## Increment 3 (2026-12-30)
Push fanout (WebCrypto VAPID/aes128gcm, claim queue migration 004),
photo-erasure + push cron endpoint, AI rate-limit/timeout, env validation,
`/api/health`, preview-readiness script/docs. See docs/PREVIEW_READINESS.md.
