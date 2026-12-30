# Existing system audit (2026-12-30)
- Production: vanilla HTML/CSS/JS SPA (public/app.js ~1442 lines, letters-plus, memory-book) + single Node API api/app.js (~1956 lines) on Vercel, rewrites /api/* and /l/*, cron cleanup-photos, security headers/CSP, PWA/sw.js.
- Data: NOT relational. Private Supabase table letters_store (path, body_b64) in iconic-kreation project via secret-checked RPC letters_store_op; fallbacks service-role PostgREST, legacy Vercel Blob (quota-suspended, pre-move data locked until 2027-01-25, migration retry 2027-01-26), local fs tests. JSON docs: users/<sha256(email)>.json, letters/<id>.json, profiles/<uid>.json, usernames/, inbox/, notifications/, blocks/, reports/, photos/<letter>/<id>.<ext>, business-campaigns/, ratelimit/, released-usernames/, admin-index/ (local unpushed).
- Auth: custom scrypt passwords, HMAC session cookie, tokenVersion revocation, rate limits, CSRF origin check. Admin = ADMIN_EMAIL only. Reset via Resend if configured (domain blocker).
- No subscriptions/payments in code — directive tables for those are NOT created until a real feature exists.
- Vercel deps: hosting/functions/cron, @vercel/blob legacy, env vars. No KV/Postgres/Analytics found.
- Counts (known): 261 accounts CSV 2026-12-29, 86 published=0. Live totals must be re-exported at migration freeze.
