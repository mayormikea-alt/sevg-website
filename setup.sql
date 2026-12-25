-- Run once in Supabase > SQL Editor
create table profiles (
  id uuid primary key references auth.users on delete cascade,
  gamer_tag text not null unique, email text not null,
  clan text not null default 'SΞVG', role text not null default 'User' check (role in ('User','Leader','Admin')),
  main_game text not null default 'ROS Legacy', rank text not null default 'Rookie I',
  matches int not null default 0, wins int not null default 0, kd_ratio numeric not null default 0
);
create table applications (
  id bigint generated always as identity primary key,
  gamer_tag text not null, contact text not null, game text, message text, created_at timestamptz default now()
);
create function my_role() returns text language sql security definer set search_path = public as
  $$ select role from profiles where id = auth.uid() $$;
create function new_profile() returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into profiles (id, email, gamer_tag, main_game) values (new.id, new.email,
    coalesce(new.raw_user_meta_data->>'gamer_tag', split_part(new.email,'@',1)),
    coalesce(new.raw_user_meta_data->>'main_game', 'ROS Legacy'));
  return new;
end $$;
create trigger on_signup after insert on auth.users for each row execute function new_profile();
create function guard_role() returns trigger language plpgsql as $$
begin
  if new.role <> old.role and auth.uid() is not null and my_role() <> 'Admin' then
    raise exception 'Only an admin can change roles';
  end if;
  return new;
end $$;
create trigger guard_role before update on profiles for each row execute function guard_role();
alter table profiles enable row level security;
alter table applications enable row level security;
create policy read_profiles on profiles for select using (id = auth.uid() or my_role() in ('Leader','Admin'));
create policy edit_profiles on profiles for update using (my_role() in ('Leader','Admin'));
create policy remove_profiles on profiles for delete using (my_role() = 'Admin' and id <> auth.uid());
create policy apply on applications for insert with check (true);
create policy read_applications on applications for select using (my_role() in ('Leader','Admin'));
-- Public roster without emails
create view roster as select gamer_tag, clan, role, main_game from profiles;
grant select on roster to anon, authenticated;
create policy remove_applications on applications for delete using (my_role() in ('Leader','Admin'));
