-- Run in Supabase > SQL Editor to initialize the core SΞVG tables, triggers, RLS, and Realtime.
-- Safe to re-run where IF NOT EXISTS / DROP POLICY IF EXISTS are used.

-- 1. Profiles table (linked 1:1 to auth.users)
create table if not exists public.profiles (
  id uuid primary key references auth.users on delete cascade,
  gamer_tag text not null unique,
  email text not null,
  clan text not null default 'SΞVG',
  role text not null default 'User' check (role in ('User', 'Leader', 'Admin')),
  main_game text not null default 'ROS Legacy',
  rank text not null default 'Rookie I',
  matches int not null default 0 check (matches >= 0),
  wins int not null default 0 check (wins >= 0),
  kd_ratio numeric not null default 0 check (kd_ratio >= 0),
  avatar_url text,
  approved boolean not null default false,
  approved_at timestamptz,
  approved_by uuid references auth.users(id)
);

-- 2. Tryout applications
create table if not exists public.applications (
  id bigint generated always as identity primary key,
  gamer_tag text not null,
  contact text not null,
  game text,
  message text,
  created_at timestamptz not null default now()
);

-- 3. Scrims & events
create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null,
  starts_at timestamptz not null
);

-- 4. Armory pre-orders
create table if not exists public.orders (
  id bigint generated always as identity primary key,
  item text not null,
  name text not null,
  contact text not null,
  size text,
  created_at timestamptz not null default now()
);

-- 5. Newsletter subscribers
create table if not exists public.subscribers (
  email text primary key
);

-- 6. Helper function for RLS role checks
create or replace function public.my_role() returns text
language sql security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

-- 7. Auto-create profile row on auth signup
create or replace function public.new_profile() returns trigger
language plpgsql security definer set search_path = public as $$
declare
  base_tag text;
  final_tag text;
begin
  base_tag := coalesce(
    nullif(trim(new.raw_user_meta_data->>'gamer_tag'), ''),
    split_part(new.email, '@', 1)
  );
  final_tag := base_tag;

  if exists (select 1 from public.profiles where gamer_tag = final_tag) then
    final_tag := base_tag || '_' || left(new.id::text, 6);
  end if;

  insert into public.profiles (id, email, gamer_tag, main_game, role, approved)
  values (
    new.id,
    new.email,
    final_tag,
    coalesce(nullif(trim(new.raw_user_meta_data->>'main_game'), ''), 'ROS Legacy'),
    'User',
    false
  );
  return new;
end $$;

drop trigger if exists on_signup on auth.users;
create trigger on_signup
  after insert on auth.users
  for each row execute function public.new_profile();

-- 8. Row Level Security
alter table public.profiles enable row level security;
alter table public.applications enable row level security;
alter table public.events enable row level security;
alter table public.orders enable row level security;
alter table public.subscribers enable row level security;

drop policy if exists read_profiles on public.profiles;
create policy read_profiles on public.profiles
  for select using (id = auth.uid() or public.my_role() in ('Leader', 'Admin'));

drop policy if exists edit_profiles on public.profiles;
create policy edit_profiles on public.profiles
  for update using (public.my_role() in ('Leader', 'Admin'));

drop policy if exists remove_profiles on public.profiles;
create policy remove_profiles on public.profiles
  for delete using (public.my_role() = 'Admin' and id <> auth.uid());

drop policy if exists apply on public.applications;
create policy apply on public.applications
  for insert with check (true);

drop policy if exists read_applications on public.applications;
create policy read_applications on public.applications
  for select using (public.my_role() in ('Leader', 'Admin'));

drop policy if exists remove_applications on public.applications;
create policy remove_applications on public.applications
  for delete using (public.my_role() in ('Leader', 'Admin'));

drop policy if exists see_events on public.events;
create policy see_events on public.events
  for select using (true);

drop policy if exists staff_events on public.events;
create policy staff_events on public.events
  for all using (public.my_role() in ('Leader', 'Admin'))
  with check (public.my_role() in ('Leader', 'Admin'));

drop policy if exists place_order on public.orders;
create policy place_order on public.orders
  for insert with check (true);

drop policy if exists staff_orders on public.orders;
create policy staff_orders on public.orders
  for select using (public.my_role() in ('Leader', 'Admin'));

drop policy if exists done_orders on public.orders;
create policy done_orders on public.orders
  for delete using (public.my_role() in ('Leader', 'Admin'));

drop policy if exists subscribe on public.subscribers;
create policy subscribe on public.subscribers
  for insert with check (true);

-- 9. Public approved roster view (no emails exposed)
create or replace view public.roster as
  select gamer_tag, clan, role, main_game, avatar_url
  from public.profiles
  where approved = true;

grant select on public.roster to anon, authenticated;

-- 10. Enable Realtime on profiles
do $$
begin
  if not exists (
    select 1 from pg_publication_tables
    where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'profiles'
  ) then
    alter publication supabase_realtime add table public.profiles;
  end if;
end $$;
