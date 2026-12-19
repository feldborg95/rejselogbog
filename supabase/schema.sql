-- Rejselogbog – databaseopsætning til Supabase
-- Kør hele filen i Supabase: SQL Editor → New query → indsæt → Run.
-- Filen kan køres flere gange uden at gå i stykker.

-- ─────────────────────────────────────────────────────────────
-- Profiler
-- ─────────────────────────────────────────────────────────────
create table if not exists public.profiles (
  id          uuid primary key references auth.users (id) on delete cascade,
  display_name text not null default '' check (char_length(display_name) <= 80),
  home_country_code text check (home_country_code ~ '^[A-Z]{2}$'),
  created_at  timestamptz not null default now()
);

alter table public.profiles enable row level security;

drop policy if exists "Egen profil: læs" on public.profiles;
create policy "Egen profil: læs" on public.profiles
  for select using (auth.uid() = id);

drop policy if exists "Egen profil: opret" on public.profiles;
create policy "Egen profil: opret" on public.profiles
  for insert with check (auth.uid() = id);

drop policy if exists "Egen profil: opdater" on public.profiles;
create policy "Egen profil: opdater" on public.profiles
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- Personlige indstillinger (avatar, privatlivsvalg m.m.) – tilføjet i version 4
alter table public.profiles add column if not exists settings jsonb not null default '{}'::jsonb;
alter table public.profiles drop constraint if exists profiles_settings_ok;
alter table public.profiles add constraint profiles_settings_ok
  check (jsonb_typeof(settings) = 'object' and pg_column_size(settings) < 8192);

-- Brugeren kan selv slette sin konto. Alt (profil, rejser, steder, billed-rækker)
-- forsvinder via "on delete cascade". Billedfilerne slettes af appen først.
create or replace function public.delete_my_account()
returns void
language plpgsql
security definer set search_path = ''
as $$
begin
  if auth.uid() is null then
    raise exception 'Ikke logget ind';
  end if;
  delete from auth.users where id = auth.uid();
end;
$$;

revoke all on function public.delete_my_account() from public, anon;
grant execute on function public.delete_my_account() to authenticated;

-- Opret automatisk en profil, når en bruger tilmelder sig
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, display_name)
  values (new.id, coalesce(left(new.raw_user_meta_data ->> 'display_name', 80), ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ─────────────────────────────────────────────────────────────
-- Rejser (samler flere steder, fx "Interrail 2023")
-- ─────────────────────────────────────────────────────────────
create table if not exists public.trips (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name        text not null check (char_length(name) between 1 and 120),
  description text check (char_length(description) <= 2000),
  created_at  timestamptz not null default now()
);

create index if not exists trips_user_idx on public.trips (user_id);

alter table public.trips enable row level security;

drop policy if exists "Egne rejser" on public.trips;
create policy "Egne rejser" on public.trips
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ─────────────────────────────────────────────────────────────
-- Steder (pins på kortet)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.places (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  name         text not null check (char_length(name) between 1 and 200),
  country      text,
  country_code text check (country_code ~ '^[A-Z]{2}$'),
  lat          double precision not null check (lat between -90 and 90),
  lng          double precision not null check (lng between -180 and 180),
  visited_from date,
  visited_to   date,
  notes        text check (char_length(notes) <= 10000),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now(),
  constraint places_dates_ok check (visited_to is null or visited_from is null or visited_to >= visited_from)
);

-- Tilføjet i version 2: rejser, ønskeliste, stjerner og mærker
alter table public.places add column if not exists trip_id uuid references public.trips (id) on delete set null;
alter table public.places add column if not exists status text not null default 'visited';
alter table public.places add column if not exists rating smallint;
alter table public.places add column if not exists tags text[] not null default '{}';

alter table public.places drop constraint if exists places_status_ok;
alter table public.places add constraint places_status_ok check (status in ('visited', 'wishlist'));
alter table public.places drop constraint if exists places_rating_ok;
alter table public.places add constraint places_rating_ok check (rating is null or rating between 1 and 5);
alter table public.places drop constraint if exists places_tags_ok;
alter table public.places add constraint places_tags_ok check (cardinality(tags) <= 20);

create index if not exists places_user_idx on public.places (user_id, visited_from desc);
create index if not exists places_trip_idx on public.places (trip_id);

alter table public.places enable row level security;

drop policy if exists "Egne steder" on public.places;
create policy "Egne steder" on public.places
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and (trip_id is null or exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid()))
  );

create or replace function public.touch_updated_at()
returns trigger language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists places_touch on public.places;
create trigger places_touch before update on public.places
  for each row execute function public.touch_updated_at();

-- ─────────────────────────────────────────────────────────────
-- Billeder
-- ─────────────────────────────────────────────────────────────
create table if not exists public.photos (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id     uuid not null references public.places (id) on delete cascade,
  storage_path text not null unique,
  caption      text check (char_length(caption) <= 500),
  width        int,
  height       int,
  taken_at     timestamptz,
  created_at   timestamptz not null default now()
);

create index if not exists photos_place_idx on public.photos (place_id, created_at);

-- Tilføjet i version 5: forsidebillede og rækkefølge.
-- cover_photo_id har bevidst ingen fremmednøgle: en ekstra relation mellem places og
-- photos ville gøre appens forespørgsler tvetydige. Peger den på et slettet billede,
-- bruges bare det første billede.
alter table public.places add column if not exists cover_photo_id uuid;
alter table public.photos add column if not exists sort_order integer;

alter table public.photos enable row level security;

drop policy if exists "Egne billeder" on public.photos;
create policy "Egne billeder" on public.photos
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.places p where p.id = place_id and p.user_id = auth.uid())
  );

-- ─────────────────────────────────────────────────────────────
-- Dagbog: korte indlæg for hver dag på et sted (tilføjet i version 7)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.journal_entries (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  entry_date  date not null,
  body        text not null check (char_length(body) between 1 and 10000),
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists journal_place_idx on public.journal_entries (place_id, entry_date);
create index if not exists journal_user_idx on public.journal_entries (user_id, entry_date);

drop trigger if exists journal_touch on public.journal_entries;
create trigger journal_touch before update on public.journal_entries
  for each row execute function public.touch_updated_at();

alter table public.journal_entries enable row level security;

drop policy if exists "Egne dagbogsindlæg" on public.journal_entries;
create policy "Egne dagbogsindlæg" on public.journal_entries
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.places p where p.id = place_id and p.user_id = auth.uid())
  );

-- ─────────────────────────────────────────────────────────────
-- Tjekliste til planlagte rejser (tilføjet i version 8)
-- ─────────────────────────────────────────────────────────────
create table if not exists public.checklist_items (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users (id) on delete cascade,
  place_id    uuid not null references public.places (id) on delete cascade,
  text        text not null check (char_length(text) between 1 and 200),
  done        boolean not null default false,
  position    integer not null default 0,
  created_at  timestamptz not null default now()
);

create index if not exists checklist_place_idx on public.checklist_items (place_id, position);

alter table public.checklist_items enable row level security;

drop policy if exists "Egne tjeklister" on public.checklist_items;
create policy "Egne tjeklister" on public.checklist_items
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.places p where p.id = place_id and p.user_id = auth.uid())
  );

-- ─────────────────────────────────────────────────────────────
-- Delte rejser (tilføjet i version 8): et hemmeligt link til én rejse.
-- Den, der har linket, kan se rejsens besøgte steder, billeder og – hvis
-- ejeren vil – noter og dagbog. Intet andet. Linket kan slettes når som helst.
-- ─────────────────────────────────────────────────────────────
create table if not exists public.trip_shares (
  token        text primary key check (char_length(token) >= 20),
  trip_id      uuid not null unique references public.trips (id) on delete cascade,
  user_id      uuid not null default auth.uid() references auth.users (id) on delete cascade,
  show_journal boolean not null default true,
  created_at   timestamptz not null default now()
);

alter table public.trip_shares enable row level security;

drop policy if exists "Egne delinger" on public.trip_shares;
create policy "Egne delinger" on public.trip_shares
  for all using (auth.uid() = user_id)
  with check (
    auth.uid() = user_id
    and exists (select 1 from public.trips t where t.id = trip_id and t.user_id = auth.uid())
  );

-- Den delte rejse som ét JSON-dokument. Kører med ejerens rettigheder (security definer),
-- men kun for den rejse, tokenet peger på.
create or replace function public.get_shared_trip(share_token text)
returns jsonb
language sql
stable
security definer
set search_path = public
as $$
  select jsonb_build_object(
    'trip', jsonb_build_object('name', t.name, 'description', t.description),
    'owner', (select pr.display_name from public.profiles pr where pr.id = t.user_id),
    'show_journal', s.show_journal,
    'places', coalesce((
      select jsonb_agg(jsonb_build_object(
        'id', p.id, 'name', p.name, 'country', p.country, 'country_code', p.country_code,
        'lat', p.lat, 'lng', p.lng, 'visited_from', p.visited_from, 'visited_to', p.visited_to,
        'rating', p.rating, 'tags', p.tags, 'cover_photo_id', p.cover_photo_id,
        'notes', case when s.show_journal then p.notes else null end,
        'photos', coalesce((
          select jsonb_agg(jsonb_build_object('id', ph.id, 'path', ph.storage_path, 'caption', ph.caption, 'taken_at', ph.taken_at)
                           order by ph.sort_order nulls last, ph.taken_at nulls last, ph.created_at)
          from public.photos ph where ph.place_id = p.id), '[]'::jsonb),
        'journal', case when s.show_journal then coalesce((
          select jsonb_agg(jsonb_build_object('id', j.id, 'entry_date', j.entry_date, 'body', j.body) order by j.entry_date, j.created_at)
          from public.journal_entries j where j.place_id = p.id), '[]'::jsonb) else '[]'::jsonb end
      ) order by p.visited_from nulls last, p.created_at)
      from public.places p where p.trip_id = t.id and p.status = 'visited'), '[]'::jsonb)
  )
  from public.trip_shares s
  join public.trips t on t.id = s.trip_id
  where s.token = share_token;
$$;

revoke all on function public.get_shared_trip(text) from public;
grant execute on function public.get_shared_trip(text) to anon, authenticated;

-- Må et billede vises, fordi det hører til en delt rejse? (bruges af storage-reglen herunder)
create or replace function public.is_shared_photo(object_name text)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.photos ph
    join public.places p on p.id = ph.place_id
    join public.trip_shares s on s.trip_id = p.trip_id
    where p.status = 'visited'
      and (ph.storage_path = object_name or regexp_replace(ph.storage_path, '\.jpg$', '', 'i') || '.thumb.jpg' = object_name)
  );
$$;

revoke all on function public.is_shared_photo(text) from public;
grant execute on function public.is_shared_photo(text) to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Livstegn (tilføjet i version 9): en harmløs forespørgsel, som en automatisk opgave
-- på GitHub kalder hver 3. dag, så Supabase ikke sætter projektet på pause.
-- Den læser ingen data.
-- ─────────────────────────────────────────────────────────────
create or replace function public.ping()
returns text
language sql
stable
set search_path = public
as $$ select 'pong ' || now()::text $$;

revoke all on function public.ping() from public;
grant execute on function public.ping() to anon, authenticated;

-- ─────────────────────────────────────────────────────────────
-- Adgang for indloggede brugere. Nyere Supabase-projekter giver ikke selv
-- adgang til nye tabeller, så det gøres eksplicit her. Hvilke rækker man må
-- se, styres stadig af reglerne (RLS) ovenfor. Ikke-indloggede får ingen adgang.
-- ─────────────────────────────────────────────────────────────
grant usage on schema public to authenticated;
grant select, insert, update on public.profiles to authenticated;
grant select, insert, update, delete on public.trips to authenticated;
grant select, insert, update, delete on public.places to authenticated;
grant select, insert, update, delete on public.photos to authenticated;
grant select, insert, update, delete on public.journal_entries to authenticated;
grant select, insert, update, delete on public.checklist_items to authenticated;
grant select, insert, update, delete on public.trip_shares to authenticated;

-- ─────────────────────────────────────────────────────────────
-- Storage: privat bucket. Filer ligger som <user_id>/<place_id>/<fil>
-- ─────────────────────────────────────────────────────────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 15728640, array['image/jpeg', 'image/png', 'image/webp', 'image/gif'])
on conflict (id) do update
  set public = excluded.public,
      file_size_limit = excluded.file_size_limit,
      allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists "Egne filer: læs" on storage.objects;
create policy "Egne filer: læs" on storage.objects
  for select to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Egne filer: upload" on storage.objects;
create policy "Egne filer: upload" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

drop policy if exists "Egne filer: slet" on storage.objects;
create policy "Egne filer: slet" on storage.objects
  for delete to authenticated
  using (bucket_id = 'photos' and (storage.foldername(name))[1] = auth.uid()::text);

-- Billeder fra delte rejser kan vises af alle med linket (stierne kendes kun via linket)
drop policy if exists "Delte rejser: læs billeder" on storage.objects;
create policy "Delte rejser: læs billeder" on storage.objects
  for select to anon, authenticated
  using (bucket_id = 'photos' and public.is_shared_photo(name));
