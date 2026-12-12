-- Kiroku initial schema, indexes, updated_at triggers, and strict RLS

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

-- 1. Profiles (one row per owner auth.users account)
create table public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null unique check (char_length(trim(username)) >= 2),
  display_name text,
  bio text,
  avatar_url text,
  banner_url text,
  is_public boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index idx_profiles_username_lower on public.profiles (lower(username));

create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- 2. Media Cache (canonical normalized metadata from AniList & TMDB)
create table public.media_cache (
  id text primary key,
  source text not null check (source in ('anilist', 'tmdb')),
  media_type text not null check (media_type in ('anime', 'movie', 'tv')),
  title text not null,
  synopsis text,
  poster_url text,
  backdrop_url text,
  total_units integer check (total_units is null or total_units >= 0),
  runtime_mins integer check (runtime_mins is null or runtime_mins >= 0),
  genres text[] not null default '{}',
  release_year integer,
  next_airing_at timestamptz,
  next_airing_ep integer,
  updated_at timestamptz not null default now()
);

create index idx_media_cache_type on public.media_cache (media_type);
create index idx_media_cache_next_airing
  on public.media_cache (next_airing_at)
  where next_airing_at is not null;

create trigger media_cache_set_updated_at
  before update on public.media_cache
  for each row execute function public.set_updated_at();

-- 3. Tracker Entries
create table public.entries (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_id text not null references public.media_cache(id) on delete restrict,
  status text not null check (status in ('watching', 'completed', 'plan', 'paused', 'dropped')),
  progress integer not null default 0 check (progress >= 0),
  score numeric(3,1) check (score is null or (score >= 0 and score <= 10)),
  is_favorite boolean not null default false,
  notes text,
  updated_at timestamptz not null default now(),
  unique (user_id, media_id)
);

create index idx_entries_user_status on public.entries (user_id, status);
create index idx_entries_user_updated on public.entries (user_id, updated_at desc);
create index idx_entries_user_favorites
  on public.entries (user_id)
  where is_favorite = true;
create index idx_entries_media_id on public.entries (media_id);

create trigger entries_set_updated_at
  before update on public.entries
  for each row execute function public.set_updated_at();

-- 4. Activity Logs (drives the 52-week AniList-style heatmap)
create table public.activity_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  media_id text not null references public.media_cache(id) on delete restrict,
  delta integer not null,
  new_progress integer not null check (new_progress >= 0),
  logged_on date not null default current_date,
  created_at timestamptz not null default now()
);

create index idx_activity_logs_user_date on public.activity_logs (user_id, logged_on desc);
create index idx_activity_logs_media_id on public.activity_logs (media_id);

-- 5. Collections & Collection Items
create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  title text not null check (char_length(trim(title)) > 0),
  description text,
  sort_order integer not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index idx_collections_user_order
  on public.collections (user_id, sort_order, created_at);

create trigger collections_set_updated_at
  before update on public.collections
  for each row execute function public.set_updated_at();

create table public.collection_items (
  id uuid primary key default gen_random_uuid(),
  collection_id uuid not null references public.collections(id) on delete cascade,
  entry_id uuid not null references public.entries(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default now(),
  unique (collection_id, entry_id)
);

create index idx_collection_items_collection_pos
  on public.collection_items (collection_id, position, added_at);
create index idx_collection_items_entry_id on public.collection_items (entry_id);

-- Row-Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.media_cache enable row level security;
alter table public.entries enable row level security;
alter table public.activity_logs enable row level security;
alter table public.collections enable row level security;
alter table public.collection_items enable row level security;

-- profiles: owner full CRUD, public read when is_public = true
create policy "profiles_select_public_or_owner"
  on public.profiles for select
  to anon, authenticated
  using (is_public = true or (select auth.uid()) = id);

create policy "profiles_insert_owner"
  on public.profiles for insert
  to authenticated
  with check ((select auth.uid()) = id);

create policy "profiles_update_owner"
  on public.profiles for update
  to authenticated
  using ((select auth.uid()) = id)
  with check ((select auth.uid()) = id);

create policy "profiles_delete_owner"
  on public.profiles for delete
  to authenticated
  using ((select auth.uid()) = id);

-- media_cache: public read, authenticated write
create policy "media_cache_select_all"
  on public.media_cache for select
  to anon, authenticated
  using (true);

create policy "media_cache_insert_authenticated"
  on public.media_cache for insert
  to authenticated
  with check ((select auth.uid()) is not null);

create policy "media_cache_update_authenticated"
  on public.media_cache for update
  to authenticated
  using ((select auth.uid()) is not null)
  with check ((select auth.uid()) is not null);

-- entries: owner full CRUD, public read when owner profile is_public = true
create policy "entries_select_public_or_owner"
  on public.entries for select
  to anon, authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = entries.user_id and p.is_public = true
    )
  );

create policy "entries_insert_owner"
  on public.entries for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "entries_update_owner"
  on public.entries for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "entries_delete_owner"
  on public.entries for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- activity_logs: owner full CRUD, public read when owner profile is_public = true
create policy "activity_logs_select_public_or_owner"
  on public.activity_logs for select
  to anon, authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = activity_logs.user_id and p.is_public = true
    )
  );

create policy "activity_logs_insert_owner"
  on public.activity_logs for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "activity_logs_update_owner"
  on public.activity_logs for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "activity_logs_delete_owner"
  on public.activity_logs for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- collections: owner full CRUD, public read when owner profile is_public = true
create policy "collections_select_public_or_owner"
  on public.collections for select
  to anon, authenticated
  using (
    (select auth.uid()) = user_id
    or exists (
      select 1 from public.profiles p
      where p.id = collections.user_id and p.is_public = true
    )
  );

create policy "collections_insert_owner"
  on public.collections for insert
  to authenticated
  with check ((select auth.uid()) = user_id);

create policy "collections_update_owner"
  on public.collections for update
  to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "collections_delete_owner"
  on public.collections for delete
  to authenticated
  using ((select auth.uid()) = user_id);

-- collection_items: owner full CRUD (must own both collection & entry), public read when collection owner is_public = true
create policy "collection_items_select_public_or_owner"
  on public.collection_items for select
  to anon, authenticated
  using (
    exists (
      select 1
      from public.collections c
      join public.profiles p on p.id = c.user_id
      where c.id = collection_items.collection_id
        and (c.user_id = (select auth.uid()) or p.is_public = true)
    )
  );

create policy "collection_items_insert_owner"
  on public.collection_items for insert
  to authenticated
  with check (
    exists (
      select 1 from public.collections c
      where c.id = collection_items.collection_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.entries e
      where e.id = collection_items.entry_id and e.user_id = (select auth.uid())
    )
  );

create policy "collection_items_update_owner"
  on public.collection_items for update
  to authenticated
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_items.collection_id and c.user_id = (select auth.uid())
    )
  )
  with check (
    exists (
      select 1 from public.collections c
      where c.id = collection_items.collection_id and c.user_id = (select auth.uid())
    )
    and exists (
      select 1 from public.entries e
      where e.id = collection_items.entry_id and e.user_id = (select auth.uid())
    )
  );

create policy "collection_items_delete_owner"
  on public.collection_items for delete
  to authenticated
  using (
    exists (
      select 1 from public.collections c
      where c.id = collection_items.collection_id and c.user_id = (select auth.uid())
    )
  );

-- Explicit Data API role grants
grant usage on schema public to anon, authenticated;
grant select on public.profiles, public.media_cache, public.entries, public.activity_logs, public.collections, public.collection_items to anon, authenticated;
grant insert, update, delete on public.profiles, public.media_cache, public.entries, public.activity_logs, public.collections, public.collection_items to authenticated;
