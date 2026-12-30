# Migration plan
1 Backup: export every letters_store row (path+body) + Blob legacy when access resumes; checksum manifest; restore test into scratch.
2 Schema: apply supabase/migrations to new project only; seed templates/settings.
3 Users: create Supabase Auth users via Admin API (server secret), legacy_id_map(legacy_uid,email,new_uuid). Passwords: legacy scrypt — test hash import support; if unsupported, users set new password via reset email (needs verified domain) — do not fake preservation.
4 Data: scripts/migration/import-legacy.mjs idempotent upserts keyed by legacy ids; photos to Supabase Storage private bucket, signed URLs; preserve token_hashes, timestamps, opened/erased state.
5 Reconcile: scripts/verification/reconcile.mjs counts users/profiles/letters/photos/replies/reports/notifications/blocks/business, orphans, duplicates, missing files.
6 Cutover (post-peak, approved): write freeze or delta sync, final reconcile, DNS/domain switch, monitor, Vercel rollback retained, old store read-only.
