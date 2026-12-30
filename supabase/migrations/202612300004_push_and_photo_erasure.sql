-- Push fanout queue + retryable photo-object deletion.
-- Apply after 202612300003. Additive only; no existing data is changed
-- except that already-erased photos become eligible for object deletion
-- (idempotent: removing a missing object is a no-op).

alter table public.notifications
  add column if not exists push_sent_at timestamptz,
  add column if not exists push_claimed_at timestamptz,
  add column if not exists push_attempts int not null default 0,
  add column if not exists push_last_error text;

create index if not exists notifications_push_pending_idx
  on public.notifications (created_at)
  where push_sent_at is null;

alter table public.letter_photos
  add column if not exists storage_deleted_at timestamptz;

-- Claim a batch of unpushed notifications for the server fanout.
-- SKIP LOCKED + claim timestamp make overlapping cron/dispatch runs safe:
-- each notification is handed to exactly one runner, and a crashed runner's
-- claim expires after 10 minutes. Attempts cap at 5 so a permanently
-- failing endpoint cannot loop forever. Service role only.
create or replace function public.claim_notifications_for_push(p_limit int default 50)
returns setof public.notifications
language plpgsql security definer set search_path = public as $$
begin
  return query
  update public.notifications n
     set push_claimed_at = now(),
         push_attempts = n.push_attempts + 1
   where n.id in (
     select id from public.notifications
      where push_sent_at is null
        and push_attempts < 5
        and (push_claimed_at is null or push_claimed_at < now() - interval '10 minutes')
      order by created_at
      limit greatest(1, least(coalesce(p_limit, 50), 200))
      for update skip locked
   )
  returning n.*;
end $$;

revoke all on function public.claim_notifications_for_push(int) from public, anon, authenticated;
grant execute on function public.claim_notifications_for_push(int) to service_role;
