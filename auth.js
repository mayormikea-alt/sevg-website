-- Run in Supabase > SQL Editor to safely bring an existing SΞVG database up to date.
-- Safe to re-run: preserves existing rows, adds missing columns/RPCs, refreshes RLS/views,
-- and enables Realtime on all live-synced tables.

-- 1. Profiles columns & constraints
alter table public.profiles
  add column if not exists clan text not null default 'SΞVG',
  add column if not exists role text not null default 'User',
  add column if not exists main_game text not null default 'ROS Legacy',
  add column if not exists rank text not null default 'Rookie I',
  add column if not exists matches int not null default 0,
  add column if not exists wins int not null default 0,
  add column if not exists kd_ratio numeric not null default 0,
  add column if not exists avatar_url text,
  add column if not exists approved boolean not null default false,
  add column if not exists approved_at timestamptz,
  add column if not exists approved_by uuid references auth.users(id);

-- 2. Ensure auxiliary tables exist
create table if not exists public.applications (
  id bigint generated always as identity primary key,
  gamer_tag text not null,
  contact text not null,
  game text,
  message text,
  created_at timestamptz not null default now()
);

create table if not exists public.events (
  id bigint generated always as identity primary key,
  title text not null,
  starts_at timestamptz not null
);

create table if not exists public.orders (
  id bigint generated always as identity primary key,
  item text not null,
  name text not null,
  contact text not null,
  size text,
  created_at timestamptz not null default now()
);

create table if not exists public.subscribers (
  email text primary key
);

-- 3. Role helper & signup trigger (collision-safe gamer_tag)
create or replace function public.my_role() returns text
language sql security definer set search_path = public as $$
  select role from public.profiles where id = auth.uid()
$$;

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
  )
  on conflict (id) do nothing;
  return new;
end $$;

drop trigger if exists on_signup on auth.users;
create trigger on_signup
  after insert on auth.users
  for each row execute function public.new_profile();

-- 4. Privilege guard trigger on profiles
create or replace function public.guard_profile_privilege() returns trigger
language plpgsql set search_path = public as $$
begin
  if auth.uid() is not null and public.my_role() <> 'Admin' then
    if new.role <> old.role then
      raise exception 'Only an admin can change roles';
    end if;
    if new.approved is distinct from old.approved then
      raise exception 'Only an admin can approve accounts';
    end if;
  end if;
  return new;
end $$;

drop trigger if exists guard_role on public.profiles;
drop trigger if exists guard_profile_privilege on public.profiles;
create trigger guard_profile_privilege
  before update on public.profiles
  for each row execute function public.guard_profile_privilege();

-- 5. Row Level Security policies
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

-- 6. Public roster view (includes avatar_url, no emails exposed)
create or replace view public.roster as
  select gamer_tag, clan, role, main_game, avatar_url
  from public.profiles
  where approved = true;

grant select on public.roster to anon, authenticated;

-- 7. Admin & member RPCs
create or replace function public.admin_set_approval(target_id uuid, is_approved boolean)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() <> 'Admin' then
    raise exception 'Access denied: Admin role required';
  end if;

  update public.profiles
  set approved = is_approved,
      approved_at = case when is_approved then now() else null end,
      approved_by = case when is_approved then auth.uid() else null end
  where id = target_id;
end $$;

create or replace function public.admin_set_role(target_id uuid, new_role text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() <> 'Admin' then
    raise exception 'Access denied: Admin role required';
  end if;

  if new_role not in ('User', 'Leader', 'Admin') then
    raise exception 'Invalid role';
  end if;

  update public.profiles
  set role = new_role
  where id = target_id;
end $$;

create or replace function public.admin_update_profile(
  target_id uuid,
  new_tag text,
  new_game text,
  new_rank text,
  new_matches int,
  new_wins int,
  new_kd numeric
)
returns void language plpgsql security definer set search_path = public as $$
begin
  if public.my_role() <> 'Admin' then
    raise exception 'Access denied: Admin role required';
  end if;

  if length(trim(new_tag)) = 0 then
    raise exception 'Gamer tag is required';
  end if;

  if new_game not in ('ROS Legacy', 'Valorant', 'Mobile Legends', 'CS2', 'Call of Duty') then
    raise exception 'Invalid division game';
  end if;

  update public.profiles
  set gamer_tag = trim(new_tag),
      main_game = new_game,
      rank = coalesce(nullif(trim(new_rank), ''), rank),
      matches = greatest(0, coalesce(new_matches, 0)),
      wins = greatest(0, coalesce(new_wins, 0)),
      kd_ratio = greatest(0, coalesce(new_kd, 0))
  where id = target_id;
end $$;

create or replace function public.update_me(tag text, game text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  if length(trim(tag)) = 0 then
    raise exception 'Gamer tag is required';
  end if;

  if game not in ('ROS Legacy', 'Valorant', 'Mobile Legends', 'CS2', 'Call of Duty') then
    raise exception 'Invalid division game';
  end if;

  update public.profiles
  set gamer_tag = trim(tag),
      main_game = game
  where id = auth.uid()
    and approved = true;
end $$;

create or replace function public.set_avatar(url text)
returns void language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set avatar_url = nullif(trim(url), '')
  where id = auth.uid();
end $$;

grant execute on function public.admin_set_approval(uuid, boolean) to authenticated;
grant execute on function public.admin_set_role(uuid, text) to authenticated;
grant execute on function public.admin_update_profile(uuid, text, text, text, int, int, numeric) to authenticated;
grant execute on function public.update_me(text, text) to authenticated;
grant execute on function public.set_avatar(text) to authenticated;

-- 8. Avatars bucket & owner-scoped policies
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists public_read_avatars on storage.objects;
create policy public_read_avatars on storage.objects
  for select to public
  using (bucket_id = 'avatars');

drop policy if exists own_avatar on storage.objects;
drop policy if exists own_avatar_insert on storage.objects;
drop policy if exists own_avatar_update on storage.objects;
drop policy if exists own_avatar_delete on storage.objects;

create policy own_avatar_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy own_avatar_update on storage.objects
  for update to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

create policy own_avatar_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);

-- 9. Realtime publication for profiles, events, orders, and applications
do $$
declare
  tbl text;
begin
  foreach tbl in array array['profiles', 'events', 'orders', 'applications'] loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- 10. Backfill any auth.users missing a profiles row
insert into public.profiles (id, email, gamer_tag, main_game, role, approved)
select
  u.id,
  u.email,
  coalesce(nullif(trim(u.raw_user_meta_data->>'gamer_tag'), ''), split_part(u.email, '@', 1)),
  coalesce(nullif(trim(u.raw_user_meta_data->>'main_game'), ''), 'ROS Legacy'),
  'User',
  false
from auth.users u
on conflict (id) do nothing;
