-- Run once, after setup.sql
create table events (id bigint generated always as identity primary key, title text not null, starts_at timestamptz not null);
create table orders (id bigint generated always as identity primary key, item text not null, name text not null, contact text not null, size text, created_at timestamptz default now());
create table subscribers (email text primary key);
alter table events enable row level security;
alter table orders enable row level security;
alter table subscribers enable row level security;
create policy see_events on events for select using (true);
create policy staff_events on events for all using (my_role() in ('Leader','Admin')) with check (my_role() in ('Leader','Admin'));
create policy place_order on orders for insert with check (true);
create policy staff_orders on orders for select using (my_role() in ('Leader','Admin'));
create policy done_orders on orders for delete using (my_role() in ('Leader','Admin'));
create policy subscribe on subscribers for insert with check (true);
create function update_me(tag text, game text) returns void language sql security definer set search_path = public as
  $$ update profiles set gamer_tag = tag, main_game = game where id = auth.uid() and length(trim(tag)) > 0 $$;
