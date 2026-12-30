# Preview sample data (revamp admin)

Hussein, 2026-12-30: "Use preview data instead of actual data please."

## What changed
- The admin preview (https://revamp.letters-admin.pages.dev) now shows
  invented sample data — 12 sample accounts (@example.com), 16 sample
  letters, 4 sample reports, sample locations/visits and audit entries —
  across Overview, Accounts, Letters, Reports, Locations and Audit.
- No actual user data is used: no legacy `letters_store` export, no
  migration of real accounts/letters, and the sample client never queries
  Supabase. Report resolve/dismiss and CSV export act on the in-memory
  sample copy only and reset on reload.
- A "Preview sample data" banner labels every admin page in this mode so
  sample rows cannot be mistaken for real ones. Sign-out is replaced by a
  "Sample preview" label, and /login redirects to the sample overview.

## Gate (apps/admin/lib/sample-data.ts)
Sample mode is on only when one of these holds:
- hostname is a preview deployment: `revamp.letters-admin.pages.dev` or
  `<hash>.letters-admin.pages.dev` (the bare production host
  `letters-admin.pages.dev` does NOT match), or
- hostname is `localhost` / `127.0.0.1`, or
- the build sets `NEXT_PUBLIC_PREVIEW_SAMPLE_DATA=1` (preview env only —
  never set this in a production environment).

Everywhere else the real guard applies unchanged: `auth.getUser()` +
`user_roles` admin row, with Postgres RLS as the data boundary.

## Optional database seed
`supabase/seed_preview_sample.sql` seeds sample visits/reports/audit rows
into the revamp preview database only, idempotently, deleting nothing.
It has not been run; the preview does not need it. Never run it against
production. Sample accounts/letters are not seeded into tables because
`profiles` requires real `auth.users` rows.

## Turning it off / real data later
Production hostnames are already excluded. When real data is wanted on a
preview, remove the hostname gate for that deployment (or serve it from a
non-`*.letters-admin.pages.dev` host) and complete the schema + admin-role
+ migration steps in docs/MIGRATION_PLAN.md / docs/CLOUDFLARE_PAGES.md.
Until then, main/production stays untouched.
