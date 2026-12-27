-- NOTE: replace <SHA256_OF_LETTERS_STORE_SECRET> with the SHA-256 hex of the
-- current LETTERS_STORE_SECRET when running this. Never commit the real hash:
-- this repo is public and the hash enables offline guessing of the secret.
-- Letters private KV via secret-checked RPC (no service_role paste needed)
create or replace function public.letters_store_op(
  p_secret text, p_action text, p_path text default null,
  p_body_b64 text default null, p_content_type text default 'application/json',
  p_prefix text default null)
returns jsonb language plpgsql security definer set search_path = public as $$
begin
  if encode(sha256(convert_to(coalesce(p_secret,''),'UTF8')),'hex') <> '<SHA256_OF_LETTERS_STORE_SECRET>' then
    raise exception 'forbidden' using errcode='42501';
  end if;
  if p_action='put' then
    insert into public.letters_store(path,body_b64,content_type,updated_at)
    values(p_path,p_body_b64,coalesce(p_content_type,'application/json'),now())
    on conflict(path) do update set body_b64=excluded.body_b64,
      content_type=excluded.content_type, updated_at=now();
    return jsonb_build_object('ok',true);
  elsif p_action='get' then
    return coalesce((select jsonb_build_object('body_b64',body_b64)
      from public.letters_store where path=p_path),'null'::jsonb);
  elsif p_action='list' then
    return coalesce((select jsonb_agg(path order by path) from public.letters_store
      where path like replace(replace(replace(coalesce(p_prefix,''),'\','\\'),'%','\%'),'_','\_') || '%'),'[]'::jsonb);
  elsif p_action='del' then
    delete from public.letters_store where path=p_path;
    return jsonb_build_object('ok',true);
  end if;
  raise exception 'bad action';
end $$;
revoke all on function public.letters_store_op(text,text,text,text,text,text) from public;
grant execute on function public.letters_store_op(text,text,text,text,text,text) to anon, authenticated;
