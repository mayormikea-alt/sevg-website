-- Run in Supabase > SQL Editor to enable avatar uploads for member.html / avatar.js.
-- Safe to re-run (uses IF NOT EXISTS and DROP POLICY IF EXISTS).

-- 1. Ensure profiles has avatar_url
alter table public.profiles
  add column if not exists avatar_url text;

-- 2. Create public avatars bucket (2 MB max, JPG / PNG / WebP)
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'avatars',
  'avatars',
  true,
  2097152,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = excluded.public,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

-- 3. Allow anyone to view avatar images (public bucket)
drop policy if exists public_read_avatars on storage.objects;
create policy public_read_avatars on storage.objects
  for select to public
  using (bucket_id = 'avatars');

-- 4. Allow authenticated users to manage only their own folder: <auth.uid()>/...
drop policy if exists own_avatar on storage.objects;
drop policy if exists own_avatar_insert on storage.objects;
drop policy if exists own_avatar_update on storage.objects;
drop policy if exists own_avatar_delete on storage.objects;

create policy own_avatar_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy own_avatar_update on storage.objects
  for update to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  )
  with check (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

create policy own_avatar_delete on storage.objects
  for delete to authenticated
  using (
    bucket_id = 'avatars'
    and (storage.foldername(name))[1] = auth.uid()::text
  );

-- 5. RPC called by avatar.js to save the uploaded avatar URL on the caller's profile
create or replace function public.set_avatar(url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  update public.profiles
  set avatar_url = nullif(trim(url), '')
  where id = auth.uid();
end $$;

grant execute on function public.set_avatar(text) to authenticated;
