-- Run once, after setup.sql
alter table profiles add column avatar_url text;
create or replace view roster as select gamer_tag, clan, role, main_game, avatar_url from profiles;
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('avatars', 'avatars', true, 2097152, array['image/jpeg','image/png','image/webp']);
create policy own_avatar on storage.objects for all to authenticated
  using (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text)
  with check (bucket_id = 'avatars' and (storage.foldername(name))[1] = auth.uid()::text);
create function set_avatar(url text) returns void language sql security definer set search_path = public as
  $$ update profiles set avatar_url = url where id = auth.uid() $$;
