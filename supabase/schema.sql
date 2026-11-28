-- Afterglow database. Paste this whole file into Supabase > SQL Editor > New query > Run.
-- It is safe to run more than once.

-- ---------- tables ----------
create table if not exists public.events (
  id            text primary key,
  code          text not null,
  name          text not null,
  host          text not null,
  type          text not null,
  date          text,
  location      text,
  description   text not null default '',
  status        text not null default 'upcoming' check (status in ('upcoming', 'live', 'ended')),
  require_name  boolean not null default true,
  auto_approve  boolean not null default false,
  slide_seconds integer not null default 6 check (slide_seconds between 2 and 60),
  demo          boolean not null default false,
  created_at    timestamptz not null default now()
);

create table if not exists public.photos (
  id         uuid primary key,
  event_id   text not null references public.events (id) on delete cascade,
  url        text not null,
  path       text,                        -- file path in the "photos" storage bucket (null for external sample photos)
  guest      text not null default 'Guest',
  status     text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected')),
  featured   boolean not null default false,
  created_at timestamptz not null default now()
);

create index if not exists photos_event_created_idx on public.photos (event_id, created_at desc);

-- ---------- access rules (row level security) ----------
-- DEMO-GRADE: there are no user accounts yet, so the public "anon" key may read and
-- change everything. Anyone who has the site can approve or delete photos if they
-- know how to call the API. Before using this for real events, add host sign-in and
-- tighten these policies (see PROJECT_HANDOFF.md).
alter table public.events enable row level security;
alter table public.photos enable row level security;

drop policy if exists "events open access" on public.events;
create policy "events open access" on public.events for all to anon, authenticated using (true) with check (true);

drop policy if exists "photos open access" on public.photos;
create policy "photos open access" on public.photos for all to anon, authenticated using (true) with check (true);

-- ---------- photo storage ----------
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', true, 10485760, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
  set public = true, file_size_limit = 10485760, allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp'];

drop policy if exists "photos bucket read" on storage.objects;
create policy "photos bucket read" on storage.objects for select to anon, authenticated using (bucket_id = 'photos');

drop policy if exists "photos bucket upload" on storage.objects;
create policy "photos bucket upload" on storage.objects for insert to anon, authenticated with check (bucket_id = 'photos');

drop policy if exists "photos bucket delete" on storage.objects;
create policy "photos bucket delete" on storage.objects for delete to anon, authenticated using (bucket_id = 'photos');

-- ---------- live updates ----------
do $$
begin
  alter publication supabase_realtime add table public.events;
exception when duplicate_object then null;
end $$;

do $$
begin
  alter publication supabase_realtime add table public.photos;
exception when duplicate_object then null;
end $$;
