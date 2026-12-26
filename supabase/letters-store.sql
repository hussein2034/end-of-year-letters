-- Private key/value store for End-of-Year Letters (run once in Supabase SQL Editor).
-- RLS enabled with NO policies: anon/authenticated get nothing; only the
-- service_role key (server-side Vercel env) can read/write.
create table if not exists public.letters_store (
  path text primary key,
  body_b64 text not null,
  content_type text not null default 'application/json',
  updated_at timestamptz not null default now()
);
alter table public.letters_store enable row level security;
revoke all on public.letters_store from anon, authenticated;
