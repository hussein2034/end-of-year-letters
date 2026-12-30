# Merge gate — revamp -> main
Merge ONLY when ALL true + Hussein explicit approval:
[ ] Feature parity vs FEATURE_INVENTORY verified live on preview (real UI, phone width, recipient link, second account)
[ ] Schema applied to rzoykwptulywqejitjku, RLS tested per role, admin role server-verified
[ ] Backup verified restorable; migration dry-run + reconciliation zero critical discrepancies; old links open
[ ] Auth migration: scrypt hashes cannot be assumed importable into Supabase Auth — verify supported import, else forced password-reset flow communicated
[ ] Cloudflare Workers previews for web+admin pass; domains confirmed (do not invent); secrets in Cloudflare, DB password rotated
[ ] Peak period over; cutover plan + rollback (Vercel main retained) approved
Until then: main untouched, no production cutover, revamp branch only. Keep revamp updated from main regularly to stay mergeable; resolve conflicts on revamp, never force main.
