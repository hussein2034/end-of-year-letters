-- Letters revamp, part 2: RPCs, RLS tightening, storage, admin views.
-- Apply ONLY to the new project rzoykwptulywqejitjku, after
-- 202612300001_revamp_schema.sql. Production main is untouched.
--
-- Security model:
--   * Recipients have no account identity, so opening/replying/reporting a
--     letter happens ONLY through security-definer RPCs that verify the
--     sha256 token hash (+ recipient name) before returning anything.
--     anon/authenticated get NO direct table access to letters, links,
--     photos, replies or reports beyond the owner/admin RLS policies.
--   * letter_photos storage paths are returned by open_letter only after the
--     token+name check; the bucket is private, so the web server must still
--     mint a short-lived signed URL (secret key) for the recipient. A leaked
--     path alone cannot be downloaded.
--   * Username changes go through claim_username() (released-name hold);
--     direct UPDATE of profiles.username is revoked at column level.
--   * Business sends are counted only through consume_business_send().

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Released usernames (30-day hold after a rename, previous owner may reclaim)
-- ---------------------------------------------------------------------------
create table if not exists public.released_usernames (
  username text primary key check (username ~ '^[a-z0-9][a-z0-9._]{2,23}$'),
  previous_user_id uuid references public.profiles(id) on delete set null,
  released_at timestamptz not null default now(),
  hold_until timestamptz not null default (now() + interval '30 days')
);
alter table public.released_usernames enable row level security;
-- No policies: RPC-only (claim_username / release_username), admin via service role.

-- Reports: resolution stamp columns + status domain.
alter table public.reports add column if not exists resolved_at timestamptz;
alter table public.reports add column if not exists resolved_by uuid references public.profiles(id) on delete set null;
update public.reports set status = 'open' where status not in ('open', 'resolved', 'dismissed');
do $$ begin
  alter table public.reports add constraint reports_status_check check (status in ('open', 'resolved', 'dismissed'));
exception when duplicate_object then null; end $$;

-- Business usage: month format + non-negative sends.
do $$ begin
  alter table public.business_usage add constraint business_usage_month_check check (month ~ '^\d{4}-(0[1-9]|1[0-2])$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.business_usage add constraint business_usage_sends_check check (sends >= 0);
exception when duplicate_object then null; end $$;

-- ---------------------------------------------------------------------------
-- updated_at triggers
-- ---------------------------------------------------------------------------
create or replace function public.set_updated_at() returns trigger
language plpgsql set search_path = public as $$
begin new.updated_at := now(); return new; end $$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
  for each row execute function public.set_updated_at();
drop trigger if exists letters_set_updated_at on public.letters;
create trigger letters_set_updated_at before update on public.letters
  for each row execute function public.set_updated_at();

-- Reports: stamp resolution + audit every status change.
create or replace function public.reports_stamp_resolution() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.status in ('resolved', 'dismissed') and old.status is distinct from new.status then
    new.resolved_at := now();
    new.resolved_by := auth.uid();
  elsif new.status = 'open' then
    new.resolved_at := null;
    new.resolved_by := null;
  end if;
  return new;
end $$;
drop trigger if exists reports_stamp_resolution on public.reports;
create trigger reports_stamp_resolution before update of status on public.reports
  for each row execute function public.reports_stamp_resolution();

create or replace function public.reports_audit() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if old.status is distinct from new.status then
    insert into public.audit_logs(actor_id, action, target)
    values (auth.uid(), 'report.' || new.status, new.id::text);
  end if;
  return new;
end $$;
drop trigger if exists reports_audit on public.reports;
create trigger reports_audit after update of status on public.reports
  for each row execute function public.reports_audit();

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------
create index if not exists profiles_email_lower_idx on public.profiles (lower(email));
create index if not exists profiles_username_idx on public.profiles (username) where username is not null;
create index if not exists letters_status_created_idx on public.letters (status, created_at desc);
create index if not exists letters_opened_idx on public.letters (opened_at) where opened_at is not null;
create index if not exists letters_recipient_name_idx on public.letters (lower(recipient_name));
create index if not exists letter_links_letter_idx on public.letter_links (letter_id);
create index if not exists letter_photos_letter_idx on public.letter_photos (letter_id, sort_order);
create index if not exists direct_deliveries_recipient_idx on public.direct_deliveries (recipient_id, sent_at desc);
create unique index if not exists direct_deliveries_letter_recipient_uidx
  on public.direct_deliveries (letter_id, recipient_id);
create index if not exists replies_letter_idx on public.replies (letter_id, created_at);
create index if not exists reports_status_created_idx on public.reports (status, created_at desc);
create index if not exists reports_letter_idx on public.reports (letter_id);
create index if not exists blocks_blocked_idx on public.blocks (blocked_id);
create index if not exists visits_day_idx on public.visits (day desc);
create unique index if not exists visits_day_place_uidx on public.visits
  (day, coalesce(country, ''), coalesce(region, ''), coalesce(city, ''));
create index if not exists audit_logs_created_idx on public.audit_logs (created_at desc);
create index if not exists push_subscriptions_user_idx on public.push_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- Internal helpers (not executable by API roles)
-- ---------------------------------------------------------------------------
create or replace function public.normalize_person_name(p_name text) returns text
language sql immutable set search_path = public as $$
  select regexp_replace(btrim(coalesce(p_name, '')), '\s+', ' ', 'g')
$$;

-- Resolve a raw share token to its letter, or return no rows. The raw token
-- is never stored; only its sha256 hex digest is compared to letter_links.
create or replace function public.resolve_letter_link(p_token text)
returns table (letter_id uuid, link_id uuid)
language sql stable security definer set search_path = public, extensions as $$
  select l.id, lk.id
  from public.letter_links lk
  join public.letters l on l.id = lk.letter_id
  where p_token is not null
    and length(p_token) between 16 and 512
    and lk.token_hash = encode(digest(p_token, 'sha256'), 'hex')
    and lk.revoked_at is null
    and (lk.expires_at is null or lk.expires_at > now())
    and l.status = 'published'
$$;

revoke all on function public.normalize_person_name(text) from public, anon, authenticated;
revoke all on function public.resolve_letter_link(text) from public, anon, authenticated;
revoke all on function public.set_updated_at() from public, anon, authenticated;
revoke all on function public.handle_new_user() from public, anon, authenticated;
-- is_admin() is referenced by RLS policies evaluated as the querying role.
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- open_letter: recipient opens by token + name only (no PIN, per inventory).
-- Generic failure shape: wrong token, revoked/expired link, unpublished
-- letter and wrong name are indistinguishable to the caller.
-- ---------------------------------------------------------------------------
create or replace function public.open_letter(p_token text, p_name text)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_letter public.letters%rowtype;
  v_first_open boolean;
  v_photos jsonb;
  v_sender jsonb;
begin
  if public.normalize_person_name(p_name) = '' then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_name_mismatch');
  end if;

  select l.* into v_letter
  from public.resolve_letter_link(p_token) r
  join public.letters l on l.id = r.letter_id;

  if not found
     or lower(public.normalize_person_name(v_letter.recipient_name))
        <> lower(public.normalize_person_name(p_name)) then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_name_mismatch');
  end if;

  v_first_open := v_letter.opened_at is null;
  if v_first_open then
    update public.letters set opened_at = now() where id = v_letter.id
    returning * into v_letter;
    insert into public.notifications(user_id, kind, payload)
    values (v_letter.owner_id, 'letter_opened',
            jsonb_build_object('letter_id', v_letter.id, 'recipient_name', v_letter.recipient_name));
  end if;

  -- A signed-in direct recipient opening their delivery marks it opened.
  if auth.uid() is not null then
    update public.direct_deliveries
       set state = 'opened', opened_at = coalesce(opened_at, now())
     where letter_id = v_letter.id and recipient_id = auth.uid()
       and state in ('pending', 'accepted');
  end if;

  -- Photos: storage paths only, and only inside the 24h-after-open window.
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', ph.id,
           'storage_path', case
             when ph.erased_at is not null then null
             when v_letter.opened_at < now() - interval '24 hours' then null
             else ph.storage_path end,
           'caption', ph.caption,
           'note', ph.note,
           'sort_order', ph.sort_order,
           'erased', ph.erased_at is not null
                     or v_letter.opened_at < now() - interval '24 hours'
         ) order by ph.sort_order, ph.created_at), '[]'::jsonb)
    into v_photos
    from public.letter_photos ph
   where ph.letter_id = v_letter.id;

  select jsonb_build_object('display_name', p.display_name, 'username', p.username)
    into v_sender
    from public.profiles p where p.id = v_letter.owner_id;

  return jsonb_build_object(
    'ok', true,
    'letter', jsonb_build_object(
      'id', v_letter.id,
      'recipient_name', v_letter.recipient_name,
      'message', v_letter.message,
      'opening_style', v_letter.opening_style,
      'is_business', v_letter.is_business,
      'template_key', v_letter.template_key,
      'opened_at', v_letter.opened_at,
      'created_at', v_letter.created_at,
      'first_open', v_first_open,
      'sender', v_sender
    ),
    'photos', v_photos
  );
end $$;

-- ---------------------------------------------------------------------------
-- reply_to_letter: same token+name check; reply lands in the sender's inbox
-- as a replies row plus a notification.
-- ---------------------------------------------------------------------------
create or replace function public.reply_to_letter(
  p_token text, p_name text, p_message text, p_sender_name text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_letter public.letters%rowtype;
  v_reply_id uuid;
begin
  if p_message is null or length(btrim(p_message)) = 0 or length(p_message) > 5000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_message');
  end if;

  select l.* into v_letter
  from public.resolve_letter_link(p_token) r
  join public.letters l on l.id = r.letter_id;

  if not found
     or lower(public.normalize_person_name(v_letter.recipient_name))
        <> lower(public.normalize_person_name(p_name)) then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_name_mismatch');
  end if;

  insert into public.replies(letter_id, sender_name, message)
  values (v_letter.id,
          nullif(left(btrim(coalesce(p_sender_name, '')), 120), ''),
          btrim(p_message))
  returning id into v_reply_id;

  insert into public.notifications(user_id, kind, payload)
  values (v_letter.owner_id, 'letter_reply',
          jsonb_build_object('letter_id', v_letter.id, 'reply_id', v_reply_id));

  return jsonb_build_object('ok', true, 'reply_id', v_reply_id);
end $$;

-- ---------------------------------------------------------------------------
-- report_letter: token possession is enough to report; if a name is given it
-- must match. Duplicate open reports for the same letter collapse to one.
-- ---------------------------------------------------------------------------
create or replace function public.report_letter(
  p_token text, p_reason text, p_name text default null)
returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_letter public.letters%rowtype;
  v_report_id uuid;
begin
  if p_reason is null or length(btrim(p_reason)) = 0 or length(p_reason) > 1000 then
    return jsonb_build_object('ok', false, 'error', 'invalid_reason');
  end if;

  select l.* into v_letter
  from public.resolve_letter_link(p_token) r
  join public.letters l on l.id = r.letter_id;

  if not found
     or (p_name is not null
         and lower(public.normalize_person_name(v_letter.recipient_name))
             <> lower(public.normalize_person_name(p_name))) then
    return jsonb_build_object('ok', false, 'error', 'not_found_or_name_mismatch');
  end if;

  select id into v_report_id from public.reports
   where letter_id = v_letter.id and status = 'open'
   order by created_at limit 1;
  if v_report_id is not null then
    return jsonb_build_object('ok', true, 'report_id', v_report_id, 'duplicate', true);
  end if;

  insert into public.reports(letter_id, reason)
  values (v_letter.id, btrim(p_reason))
  returning id into v_report_id;

  return jsonb_build_object('ok', true, 'report_id', v_report_id, 'duplicate', false);
end $$;

-- ---------------------------------------------------------------------------
-- search_profiles: public profiles only, minimal columns, bounded limit.
-- ---------------------------------------------------------------------------
create or replace function public.search_profiles(p_q text, p_limit int default 20)
returns table (id uuid, display_name text, username text, bio text)
language sql stable security definer set search_path = public as $$
  select p.id, p.display_name, p.username, p.bio
  from public.profiles p
  where p.visibility = 'public'
    and p.username is not null
    and length(btrim(coalesce(p_q, ''))) >= 2
    and (p.username ilike '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%'
         or p.display_name ilike '%' || replace(replace(replace(btrim(p_q), '\', '\\'), '%', '\%'), '_', '\_') || '%')
  order by (lower(p.username) = lower(btrim(p_q))) desc, p.username
  limit least(greatest(coalesce(p_limit, 20), 1), 50)
$$;

-- ---------------------------------------------------------------------------
-- record_visit: aggregate counter only (day + coarse place). The web server
-- should rate-limit this; anon can call it so the landing page can count.
-- Backfill for older days is service-role only.
-- ---------------------------------------------------------------------------
create or replace function public.record_visit(
  p_country text default null, p_region text default null,
  p_city text default null, p_day date default current_date)
returns bigint
language plpgsql security definer set search_path = public as $$
declare
  v_day date := coalesce(p_day, current_date);
  v_total bigint;
begin
  if auth.role() is distinct from 'service_role'
     and (v_day > current_date + 1 or v_day < current_date - 7) then
    raise exception 'visit day out of range';
  end if;
  insert into public.visits(day, country, region, city, count)
  values (v_day,
          nullif(left(btrim(coalesce(p_country, '')), 80), ''),
          nullif(left(btrim(coalesce(p_region, '')), 80), ''),
          nullif(left(btrim(coalesce(p_city, '')), 80), ''),
          1)
  on conflict (day, coalesce(country, ''), coalesce(region, ''), coalesce(city, ''))
  do update set count = public.visits.count + 1
  returning count into v_total;
  return v_total;
end $$;

-- ---------------------------------------------------------------------------
-- claim_username / release_username: atomic, with the released-name hold.
-- ---------------------------------------------------------------------------
create or replace function public.claim_username(p_username text)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_username text := lower(btrim(coalesce(p_username, '')));
  v_current text;
  v_holder uuid;
  v_hold_until timestamptz;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;
  if v_username !~ '^[a-z0-9][a-z0-9._]{2,23}$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_username');
  end if;

  -- Serialize concurrent claims of the same name; the unique index is the backstop.
  perform pg_advisory_xact_lock(hashtext('claim_username:' || v_username));

  select username into v_current from public.profiles where id = v_uid for update;
  if not found then
    return jsonb_build_object('ok', false, 'error', 'profile_not_found');
  end if;
  if v_current = v_username then
    return jsonb_build_object('ok', true, 'username', v_username, 'unchanged', true);
  end if;

  select previous_user_id, hold_until into v_holder, v_hold_until
    from public.released_usernames where username = v_username;
  if found and v_hold_until > now() and v_holder is distinct from v_uid then
    return jsonb_build_object('ok', false, 'error', 'username_on_hold', 'hold_until', v_hold_until);
  end if;

  if exists (select 1 from public.profiles where username = v_username and id <> v_uid) then
    return jsonb_build_object('ok', false, 'error', 'username_taken');
  end if;

  if v_current is not null then
    insert into public.released_usernames(username, previous_user_id, released_at, hold_until)
    values (v_current, v_uid, now(), now() + interval '30 days')
    on conflict (username) do update
      set previous_user_id = excluded.previous_user_id,
          released_at = excluded.released_at,
          hold_until = excluded.hold_until;
  end if;

  begin
    update public.profiles set username = v_username where id = v_uid;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'error', 'username_taken');
  end;

  delete from public.released_usernames where username = v_username;
  insert into public.audit_logs(actor_id, action, target)
  values (v_uid, 'username.claim', v_username);

  return jsonb_build_object('ok', true, 'username', v_username, 'previous_username', v_current);
end $$;

create or replace function public.release_username()
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := auth.uid();
  v_current text;
begin
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'unauthenticated');
  end if;
  select username into v_current from public.profiles where id = v_uid for update;
  if v_current is null then
    return jsonb_build_object('ok', true, 'released', null);
  end if;
  insert into public.released_usernames(username, previous_user_id, released_at, hold_until)
  values (v_current, v_uid, now(), now() + interval '30 days')
  on conflict (username) do update
    set previous_user_id = excluded.previous_user_id,
        released_at = excluded.released_at,
        hold_until = excluded.hold_until;
  update public.profiles set username = null where id = v_uid;
  insert into public.audit_logs(actor_id, action, target)
  values (v_uid, 'username.release', v_current);
  return jsonb_build_object('ok', true, 'released', v_current,
                            'hold_until', now() + interval '30 days');
end $$;

-- ---------------------------------------------------------------------------
-- Business quota: 10 free sends/month. consume is atomic and self-only
-- (admins/service role may act for another user).
-- ---------------------------------------------------------------------------
create or replace function public.business_quota_status(
  p_user_id uuid default null, p_month text default null)
returns jsonb
language plpgsql stable security definer set search_path = public as $$
declare
  v_uid uuid := coalesce(p_user_id, auth.uid());
  v_month text := coalesce(p_month, to_char(now() at time zone 'utc', 'YYYY-MM'));
  v_used int;
begin
  if v_uid is null or (v_uid <> auth.uid() and not public.is_admin()
                       and auth.role() is distinct from 'service_role') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_month');
  end if;
  select sends into v_used from public.business_usage
   where user_id = v_uid and month = v_month;
  v_used := coalesce(v_used, 0);
  return jsonb_build_object('ok', true, 'month', v_month, 'used', v_used,
                            'limit', 10, 'remaining', greatest(10 - v_used, 0));
end $$;

create or replace function public.consume_business_send(
  p_count int default 1, p_user_id uuid default null, p_month text default null)
returns jsonb
language plpgsql security definer set search_path = public as $$
declare
  v_uid uuid := coalesce(p_user_id, auth.uid());
  v_month text := coalesce(p_month, to_char(now() at time zone 'utc', 'YYYY-MM'));
  v_count int := coalesce(p_count, 1);
  v_used int;
begin
  if v_uid is null or (v_uid <> auth.uid() and not public.is_admin()
                       and auth.role() is distinct from 'service_role') then
    return jsonb_build_object('ok', false, 'error', 'forbidden');
  end if;
  if v_count < 1 or v_count > 10 then
    return jsonb_build_object('ok', false, 'error', 'invalid_count');
  end if;
  if v_month !~ '^\d{4}-(0[1-9]|1[0-2])$' then
    return jsonb_build_object('ok', false, 'error', 'invalid_month');
  end if;

  insert into public.business_usage(user_id, month, sends)
  values (v_uid, v_month, v_count)
  on conflict (user_id, month) do update
    set sends = public.business_usage.sends + excluded.sends
    where public.business_usage.sends + excluded.sends <= 10
  returning sends into v_used;

  if v_used is null then
    select sends into v_used from public.business_usage
     where user_id = v_uid and month = v_month;
    return jsonb_build_object('ok', false, 'error', 'quota_exceeded', 'month', v_month,
                              'used', coalesce(v_used, 0), 'limit', 10,
                              'remaining', greatest(10 - coalesce(v_used, 0), 0));
  end if;
  return jsonb_build_object('ok', true, 'month', v_month, 'used', v_used,
                            'limit', 10, 'remaining', 10 - v_used);
end $$;

-- ---------------------------------------------------------------------------
-- Photo erasure sweep (24h after open). Marks rows erased and returns the
-- storage paths so the caller (cron/server, secret key) deletes the objects.
-- ---------------------------------------------------------------------------
create or replace function public.erase_expired_letter_photos()
returns table (letter_photo_id uuid, storage_path text)
language sql security definer set search_path = public as $$
  update public.letter_photos ph
     set erased_at = now()
    from public.letters l
   where l.id = ph.letter_id
     and ph.erased_at is null
     and l.opened_at is not null
     and l.opened_at < now() - interval '24 hours'
  returning ph.id, ph.storage_path
$$;

-- RPC grants: revoke the default PUBLIC execute, grant per audience.
revoke all on function public.open_letter(text, text) from public;
revoke all on function public.reply_to_letter(text, text, text, text) from public;
revoke all on function public.report_letter(text, text, text) from public;
revoke all on function public.search_profiles(text, int) from public;
revoke all on function public.record_visit(text, text, text, date) from public;
revoke all on function public.claim_username(text) from public, anon;
revoke all on function public.release_username() from public, anon;
revoke all on function public.business_quota_status(uuid, text) from public, anon;
revoke all on function public.consume_business_send(int, uuid, text) from public, anon;
revoke all on function public.erase_expired_letter_photos() from public, anon, authenticated;

grant execute on function public.open_letter(text, text) to anon, authenticated;
grant execute on function public.reply_to_letter(text, text, text, text) to anon, authenticated;
grant execute on function public.report_letter(text, text, text) to anon, authenticated;
grant execute on function public.search_profiles(text, int) to anon, authenticated;
grant execute on function public.record_visit(text, text, text, date) to anon, authenticated;
grant execute on function public.claim_username(text) to authenticated;
grant execute on function public.release_username() to authenticated;
grant execute on function public.business_quota_status(uuid, text) to authenticated;
grant execute on function public.consume_business_send(int, uuid, text) to authenticated;
grant execute on function public.erase_expired_letter_photos() to service_role;

-- ---------------------------------------------------------------------------
-- RLS: fill the gaps left by migration 001 and tighten direct access.
-- ---------------------------------------------------------------------------
-- profiles: public read stays (search RPC returns fewer columns); own insert
-- as a fallback to the auth trigger; username/email/role are NOT user-editable.
drop policy if exists profiles_insert_own on public.profiles;
create policy profiles_insert_own on public.profiles for insert
  with check (id = auth.uid()
              and lower(email) = lower(coalesce(auth.jwt() ->> 'email', email)));

-- letters / links / photos: owner or admin only. Recipients never read these
-- tables directly (open_letter RPC only) — this is deliberate, no policy added.
drop policy if exists links_own on public.letter_links;
create policy links_own on public.letter_links for all
  using (exists (select 1 from public.letters l where l.id = letter_id
                 and (l.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.letters l where l.id = letter_id
                      and (l.owner_id = auth.uid() or public.is_admin())));
drop policy if exists photos_own on public.letter_photos;
create policy photos_own on public.letter_photos for all
  using (exists (select 1 from public.letters l where l.id = letter_id
                 and (l.owner_id = auth.uid() or public.is_admin())))
  with check (exists (select 1 from public.letters l where l.id = letter_id
                      and (l.owner_id = auth.uid() or public.is_admin())));

-- direct_deliveries: parties can read; only the letter owner creates;
-- recipient/owner update state; owner/admin delete.
drop policy if exists direct_parties on public.direct_deliveries;
drop policy if exists direct_select on public.direct_deliveries;
create policy direct_select on public.direct_deliveries for select
  using (recipient_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()));
drop policy if exists direct_insert on public.direct_deliveries;
create policy direct_insert on public.direct_deliveries for insert
  with check (exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()));
drop policy if exists direct_update on public.direct_deliveries;
create policy direct_update on public.direct_deliveries for update
  using (recipient_id = auth.uid() or public.is_admin()
         or exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()))
  with check (recipient_id = auth.uid() or public.is_admin()
              or exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()));
drop policy if exists direct_delete on public.direct_deliveries;
create policy direct_delete on public.direct_deliveries for delete
  using (public.is_admin()
         or exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()));

-- replies: letter owner (or admin) reads/deletes; inserts via RPC only.
drop policy if exists replies_owner_read on public.replies;
create policy replies_owner_read on public.replies for select
  using (public.is_admin()
         or exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()));
drop policy if exists replies_owner_delete on public.replies;
create policy replies_owner_delete on public.replies for delete
  using (public.is_admin()
         or exists (select 1 from public.letters l where l.id = letter_id and l.owner_id = auth.uid()));

-- notifications: own read + mark-read; creation via RPC/server only.
drop policy if exists notifications_own on public.notifications;
drop policy if exists notifications_select on public.notifications;
create policy notifications_select on public.notifications for select
  using (user_id = auth.uid() or public.is_admin());
drop policy if exists notifications_update on public.notifications;
create policy notifications_update on public.notifications for update
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- blocks / push: own rows only, with check on writes.
drop policy if exists blocks_own on public.blocks;
create policy blocks_own on public.blocks for all
  using (blocker_id = auth.uid()) with check (blocker_id = auth.uid());
drop policy if exists push_own on public.push_subscriptions;
create policy push_own on public.push_subscriptions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reports: admin only for direct access; inserts via report_letter RPC only.
drop policy if exists admin_all_reports on public.reports;
create policy admin_all_reports on public.reports for all
  using (public.is_admin()) with check (public.is_admin());

-- business_usage: own/admin read; writes via consume_business_send only.
drop policy if exists business_usage_read on public.business_usage;
create policy business_usage_read on public.business_usage for select
  using (user_id = auth.uid() or public.is_admin());

-- visits: admin read only; writes via record_visit only.
drop policy if exists visits_admin_read on public.visits;
create policy visits_admin_read on public.visits for select
  using (public.is_admin());

-- audit_logs / legacy_id_map: admin read only; writes via triggers/RPC/server.
drop policy if exists audit_admin_read on public.audit_logs;
create policy audit_admin_read on public.audit_logs for select
  using (public.is_admin());
drop policy if exists legacy_map_admin_read on public.legacy_id_map;
create policy legacy_map_admin_read on public.legacy_id_map for select
  using (public.is_admin());

-- user_roles: select own/admin (001) stays; no client writes at all.

-- ---------------------------------------------------------------------------
-- Table grants: anon gets nothing directly; authenticated gets the minimum
-- the RLS policies above then filter.
-- ---------------------------------------------------------------------------
revoke all on public.profiles, public.user_roles, public.letters, public.letter_links,
  public.letter_photos, public.direct_deliveries, public.replies, public.notifications,
  public.blocks, public.reports, public.push_subscriptions, public.business_usage,
  public.visits, public.legacy_id_map, public.audit_logs, public.released_usernames
  from anon;

revoke all on public.user_roles, public.replies, public.notifications, public.reports,
  public.business_usage, public.visits, public.legacy_id_map, public.audit_logs,
  public.released_usernames from authenticated;

grant select, insert on public.profiles to authenticated;
revoke update on public.profiles from authenticated;
grant update (display_name, bio, visibility, allow_direct_letters,
              allow_anonymous_direct, direct_from, last_active_at)
  on public.profiles to authenticated;

grant select on public.user_roles to authenticated;
-- Column-level writes: owners cannot forge opened_at/legacy ids/erasure state.
grant select, delete on public.letters to authenticated;
grant insert (id, owner_id, recipient_name, message, opening_style, status,
              is_business, template_key, created_at, updated_at)
  on public.letters to authenticated;
grant update (recipient_name, message, opening_style, status, is_business, template_key)
  on public.letters to authenticated;
grant select, delete on public.letter_links to authenticated;
grant insert (id, letter_id, token_hash, expires_at, revoked_at, created_at)
  on public.letter_links to authenticated;
grant update (expires_at, revoked_at) on public.letter_links to authenticated;
grant select, delete on public.letter_photos to authenticated;
grant insert (id, letter_id, storage_path, mime, size_bytes, caption, note, sort_order, created_at)
  on public.letter_photos to authenticated;
grant update (storage_path, mime, size_bytes, caption, note, sort_order)
  on public.letter_photos to authenticated;
grant select, delete on public.direct_deliveries to authenticated;
grant insert (id, letter_id, recipient_id, anonymous, state, sent_at, opened_at)
  on public.direct_deliveries to authenticated;
grant update (state, opened_at) on public.direct_deliveries to authenticated;
grant select, delete on public.replies to authenticated;
grant select on public.notifications to authenticated;
grant update (read_at) on public.notifications to authenticated;
grant select, insert, delete on public.blocks to authenticated;
grant select on public.reports to authenticated;
grant update (status) on public.reports to authenticated; -- RLS restricts to admins
grant select, insert, update, delete on public.push_subscriptions to authenticated;
grant select on public.business_usage to authenticated;
grant select on public.visits to authenticated;          -- RLS restricts to admins
grant select on public.legacy_id_map to authenticated;   -- RLS restricts to admins
grant select on public.audit_logs to authenticated;      -- RLS restricts to admins
-- released_usernames: no grant to anon/authenticated (RPC only).

-- ---------------------------------------------------------------------------
-- Admin views (security_invoker so RLS applies: only admins see everything;
-- non-admins see at most their own rows through the underlying policies).
-- ---------------------------------------------------------------------------
create or replace view public.admin_account_summary
with (security_invoker = true) as
select p.id, p.email, p.display_name, p.username, p.created_at, p.last_active_at,
       count(l.id) as letters_total,
       count(l.id) filter (where l.status = 'published') as letters_published,
       count(l.id) filter (where l.opened_at is not null) as letters_opened
from public.profiles p
left join public.letters l on l.owner_id = p.id
group by p.id;

create or replace view public.admin_overview_stats
with (security_invoker = true) as
select
  (select count(*) from public.profiles) as users,
  (select count(*) from public.letters) as letters,
  (select count(*) from public.letters where status = 'published') as letters_published,
  (select count(*) from public.letters where opened_at is not null) as letters_opened,
  (select count(*) from public.reports where status = 'open') as reports_open,
  (select count(*) from public.reports) as reports_total,
  (select coalesce(sum(count), 0) from public.visits) as visits;

create or replace view public.admin_locations
with (security_invoker = true) as
select country, region, city, sum(count)::bigint as visits, max(day) as last_day
from public.visits
group by country, region, city;

-- Oversight without message bodies.
create or replace view public.admin_letter_oversight
with (security_invoker = true) as
select l.id, l.legacy_id, l.owner_id, p.email as owner_email, p.username as owner_username,
       l.recipient_name, l.opening_style, l.status, l.is_business, l.template_key,
       l.opened_at, l.created_at, l.updated_at
from public.letters l
join public.profiles p on p.id = l.owner_id;

-- Public profile cards for logged-out visitors: minimal columns, public
-- profiles only. (anon has no direct grant on profiles, so emails of public
-- profiles are never exposed; this view runs as owner to bypass that grant
-- gap but is constrained to visibility='public' and safe columns.)
create or replace view public.public_profiles as
select id, display_name, username, bio, allow_direct_letters,
       allow_anonymous_direct, direct_from, created_at
from public.profiles
where visibility = 'public' and username is not null;
grant select on public.public_profiles to anon, authenticated;

revoke all on public.admin_account_summary, public.admin_overview_stats,
  public.admin_locations, public.admin_letter_oversight from anon;
grant select on public.admin_account_summary, public.admin_overview_stats,
  public.admin_locations, public.admin_letter_oversight to authenticated;

-- ---------------------------------------------------------------------------
-- Storage: private letter-photos bucket, owner-folder policies.
-- Path convention: <owner-uuid>/<letter-uuid>/<photo-file>
-- Recipients get NO storage policy; the server mints signed URLs after a
-- successful open_letter check.
-- ---------------------------------------------------------------------------
do $$
begin
  if exists (select 1 from pg_namespace where nspname = 'storage') then
    insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
    values ('letter-photos', 'letter-photos', false, 10485760,
            array['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/heic', 'image/heif'])
    on conflict (id) do update
      set public = false,
          file_size_limit = excluded.file_size_limit,
          allowed_mime_types = excluded.allowed_mime_types;
  end if;
end $$;

do $$
begin
  if exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
             where n.nspname = 'storage' and c.relname = 'objects') then
    execute 'drop policy if exists letter_photos_owner_select on storage.objects';
    execute $p$create policy letter_photos_owner_select on storage.objects for select
      using (bucket_id = 'letter-photos'
             and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()))$p$;
    execute 'drop policy if exists letter_photos_owner_insert on storage.objects';
    execute $p$create policy letter_photos_owner_insert on storage.objects for insert
      with check (bucket_id = 'letter-photos'
                  and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute 'drop policy if exists letter_photos_owner_update on storage.objects';
    execute $p$create policy letter_photos_owner_update on storage.objects for update
      using (bucket_id = 'letter-photos' and (storage.foldername(name))[1] = auth.uid()::text)
      with check (bucket_id = 'letter-photos' and (storage.foldername(name))[1] = auth.uid()::text)$p$;
    execute 'drop policy if exists letter_photos_owner_delete on storage.objects';
    execute $p$create policy letter_photos_owner_delete on storage.objects for delete
      using (bucket_id = 'letter-photos'
             and ((storage.foldername(name))[1] = auth.uid()::text or public.is_admin()))$p$;
  end if;
end $$;
