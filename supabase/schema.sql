-- End-of-Year Letters: Supabase schema for migration from Vercel Blob store.
-- Run in a NEW Supabase project SQL editor. RLS: owners only; recipient
-- unlock must go through a server function (service role) that checks
-- normalized name + scrypt PIN hash before returning content.
create table public.letters (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  recipient text not null, nicknames text[] not null default '{}',
  greeting text, body text, signature text,
  pin_hash text, token_hash text unique,
  status text not null default 'draft' check (status in ('draft','ready','opened')),
  opened_at timestamptz, attempts int not null default 0, locked_until timestamptz,
  created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table public.photos (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid not null references public.letters(id) on delete cascade,
  owner_id uuid not null references auth.users(id) on delete cascade,
  storage_path text not null, caption text, note text, sort_order int not null default 0
);
create table public.reports (
  id uuid primary key default gen_random_uuid(),
  letter_id uuid references public.letters(id) on delete set null,
  reason text, created_at timestamptz not null default now()
);
alter table public.letters enable row level security;
alter table public.photos enable row level security;
alter table public.reports enable row level security;
create policy "own letters" on public.letters
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
create policy "own photos" on public.photos
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);
-- reports: no client policies (service role / admin only).
-- Storage: create PRIVATE bucket 'letter-photos'; policy: owner folder only.
-- insert into storage.buckets (id,name,public) values ('letter-photos','letter-photos',false);
-- create policy "own photo files" on storage.objects for all
--   using (bucket_id='letter-photos' and (storage.foldername(name))[1]=auth.uid()::text)
--   with check (bucket_id='letter-photos' and (storage.foldername(name))[1]=auth.uid()::text);
