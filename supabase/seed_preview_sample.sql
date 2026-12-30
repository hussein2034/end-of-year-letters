-- Preview SAMPLE seed only — invented data, no actual user data.
-- Hussein directed 2026-12-30: revamp preview uses sample data instead of
-- actual data. The admin preview already shows sample rows from
-- apps/admin/lib/sample-data.ts without touching Supabase; this file is an
-- OPTIONAL seed for the revamp preview database (project
-- rzoykwptulywqejitjku) if sample rows are ever wanted in the tables
-- themselves. Do NOT run against production / the live Letters store.
-- Idempotent: re-running inserts nothing twice. Deletes nothing.
-- Only tables that need no auth user are seeded (visits, reports with no
-- letter, audit_logs with no actor); sample accounts/letters live in the
-- admin preview sample mode because profiles require real auth.users rows.

insert into public.visits (day, country, region, city, count)
select v.day, v.country, v.region, v.city, v.count
from (values
  (date '2026-12-30', 'Nigeria (sample)', 'Kwara', 'Ilorin', 412),
  (date '2026-12-30', 'Nigeria (sample)', 'Lagos', 'Lagos', 358),
  (date '2026-12-30', 'Nigeria (sample)', 'FCT', 'Abuja', 196),
  (date '2026-12-29', 'Ghana (sample)', 'Greater Accra', 'Accra', 74),
  (date '2026-12-29', 'United Kingdom (sample)', 'England', 'London', 51)
) as v(day, country, region, city, count)
where not exists (
  select 1 from public.visits existing
  where existing.day = v.day
    and existing.country = v.country
    and existing.region is not distinct from v.region
    and existing.city is not distinct from v.city
);

insert into public.reports (letter_id, legacy_id, reason, status, created_at) values
  (null, 'sample-preview-report-001', 'Sample report: preview moderation queue item.', 'open', '2026-12-30T05:12:00Z'),
  (null, 'sample-preview-report-002', 'Sample report: already reviewed in preview.', 'resolved', '2026-12-28T12:05:00Z'),
  (null, 'sample-preview-report-003', 'Sample report: duplicate, dismissed in preview.', 'dismissed', '2026-12-27T08:19:00Z')
on conflict (legacy_id) do nothing;

insert into public.audit_logs (actor_id, action, target, created_at)
select null, 'preview.sample_seeded', 'sample-data', '2026-12-30T08:00:00Z'
where not exists (
  select 1 from public.audit_logs
  where action = 'preview.sample_seeded' and target = 'sample-data'
);
