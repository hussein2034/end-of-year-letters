-- Direct delivery open/send enforcement + account deletion.
-- Apply after 202612300002. Server-enforces allow-direct / allow-anonymous /
-- blocks (previously client-checked only) and lets a recipient open a direct
-- letter without direct read access to public.letters.

create or replace function public.send_direct(
  p_letter_id uuid, p_recipient_id uuid, p_anonymous boolean default false)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_letter public.letters%rowtype; v_rec public.profiles%rowtype; v_id uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok',false,'error','unauthenticated'); end if;
  select * into v_letter from public.letters where id = p_letter_id and owner_id = auth.uid();
  if not found then return jsonb_build_object('ok',false,'error','letter_not_found'); end if;
  select * into v_rec from public.profiles where id = p_recipient_id;
  if not found then return jsonb_build_object('ok',false,'error','recipient_not_found'); end if;
  if v_rec.id = auth.uid() then return jsonb_build_object('ok',false,'error','cannot_send_to_self'); end if;
  if not v_rec.allow_direct_letters then return jsonb_build_object('ok',false,'error','direct_not_allowed'); end if;
  if p_anonymous and not v_rec.allow_anonymous_direct then
    return jsonb_build_object('ok',false,'error','anonymous_not_allowed'); end if;
  if exists (select 1 from public.blocks b where b.blocker_id = v_rec.id and b.blocked_id = auth.uid()) then
    return jsonb_build_object('ok',false,'error','blocked'); end if;
  insert into public.direct_deliveries(letter_id, recipient_id, anonymous, state)
  values (p_letter_id, p_recipient_id, coalesce(p_anonymous,false), 'pending')
  returning id into v_id;
  update public.letters set status = 'published' where id = p_letter_id and status = 'draft';
  insert into public.notifications(user_id, kind, payload)
  values (p_recipient_id, 'direct_letter',
          jsonb_build_object('delivery_id', v_id, 'letter_id', p_letter_id,
                             'anonymous', coalesce(p_anonymous,false)));
  return jsonb_build_object('ok', true, 'delivery_id', v_id);
end $$;

create or replace function public.open_direct_delivery(p_delivery_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_d public.direct_deliveries%rowtype; v_l public.letters%rowtype;
        v_photos jsonb; v_sender jsonb;
begin
  if auth.uid() is null then return jsonb_build_object('ok',false,'error','unauthenticated'); end if;
  select * into v_d from public.direct_deliveries
   where id = p_delivery_id and recipient_id = auth.uid();
  if not found or v_d.state = 'blocked' then
    return jsonb_build_object('ok',false,'error','not_found'); end if;
  select * into v_l from public.letters where id = v_d.letter_id;
  if not found or v_l.status = 'revoked' then
    return jsonb_build_object('ok',false,'error','not_found'); end if;
  if v_l.opened_at is null then
    update public.letters set opened_at = now() where id = v_l.id returning * into v_l;
    insert into public.notifications(user_id, kind, payload)
    values (v_l.owner_id, 'letter_opened',
            jsonb_build_object('letter_id', v_l.id, 'recipient_name', v_l.recipient_name));
  end if;
  update public.direct_deliveries set state = 'opened', opened_at = coalesce(opened_at, now())
   where id = v_d.id;
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', ph.id,
           'storage_path', case when ph.erased_at is not null
                                  or v_l.opened_at < now() - interval '24 hours'
                                then null else ph.storage_path end,
           'caption', ph.caption, 'note', ph.note, 'sort_order', ph.sort_order,
           'erased', ph.erased_at is not null or v_l.opened_at < now() - interval '24 hours')
         order by ph.sort_order, ph.created_at), '[]'::jsonb)
    into v_photos from public.letter_photos ph where ph.letter_id = v_l.id;
  if v_d.anonymous then v_sender := null;
  else select jsonb_build_object('display_name', p.display_name, 'username', p.username)
         into v_sender from public.profiles p where p.id = v_l.owner_id; end if;
  return jsonb_build_object('ok', true,
    'letter', jsonb_build_object('id', v_l.id, 'owner_id',
                case when v_d.anonymous then null else v_l.owner_id end,
                'recipient_name', v_l.recipient_name, 'message', v_l.message,
                'opening_style', v_l.opening_style, 'is_business', v_l.is_business,
                'template_key', v_l.template_key, 'opened_at', v_l.opened_at,
                'created_at', v_l.created_at, 'sender', v_sender),
    'photos', v_photos, 'anonymous', v_d.anonymous);
end $$;

-- Block the sender of a delivery without revealing anonymous identity.
create or replace function public.block_direct_sender(p_delivery_id uuid)
returns jsonb language plpgsql security definer set search_path = public as $$
declare v_owner uuid;
begin
  if auth.uid() is null then return jsonb_build_object('ok',false,'error','unauthenticated'); end if;
  select l.owner_id into v_owner from public.direct_deliveries d
    join public.letters l on l.id = d.letter_id
   where d.id = p_delivery_id and d.recipient_id = auth.uid();
  if v_owner is null then return jsonb_build_object('ok',false,'error','not_found'); end if;
  insert into public.blocks(blocker_id, blocked_id) values (auth.uid(), v_owner)
  on conflict do nothing;
  update public.direct_deliveries set state = 'blocked' where id = p_delivery_id;
  return jsonb_build_object('ok', true);
end $$;

-- Self-service account deletion: cascades profile/letters/etc, then auth user.
create or replace function public.delete_account()
returns jsonb language plpgsql security definer set search_path = public, auth as $$
begin
  if auth.uid() is null then return jsonb_build_object('ok',false,'error','unauthenticated'); end if;
  delete from auth.users where id = auth.uid();
  return jsonb_build_object('ok', true);
end $$;

revoke all on function public.send_direct(uuid,uuid,boolean) from public, anon;
revoke all on function public.open_direct_delivery(uuid) from public, anon;
revoke all on function public.block_direct_sender(uuid) from public, anon;
revoke all on function public.delete_account() from public, anon;
grant execute on function public.send_direct(uuid,uuid,boolean) to authenticated;
grant execute on function public.open_direct_delivery(uuid) to authenticated;
grant execute on function public.block_direct_sender(uuid) to authenticated;
grant execute on function public.delete_account() to authenticated;

-- Direct inserts now go through send_direct only.
drop policy if exists direct_insert on public.direct_deliveries;
