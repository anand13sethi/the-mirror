-- The Mirror: a photo path must be exactly `<owner id>/<uuid>.<webp|jpg|png>`.
--
-- The app has always named uploads that way (a random uuid and the type's extension, inside the
-- author's folder). The database now insists on it: a post's `photo_path` and the storage insert policy
-- both use `is_photo_path`, so a path with a nested folder, a `..` segment or any other name is refused
-- before it can be stored or queued for removal. Another private bucket for photos can use the same
-- function in its own policy.
--
-- The check on `posts` is added NOT VALID: it is enforced for every new row, and rows stored before it
-- are not re-checked, in case an old row was written by hand with a different name. A post is never
-- updated, so the rows that skip the check stay exactly as they were. Once the owner has confirmed none
-- is left, `alter table public.posts validate constraint posts_photo_path_check;` turns it into a full
-- check.

create function public.is_photo_path(p_path text, p_owner uuid)
returns boolean
language sql
immutable
set search_path = ''
as $$
  select p_path ~ (
    '^' || p_owner::text || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$'
  )
$$;

revoke all on function public.is_photo_path(text, uuid) from public, anon, authenticated;
grant execute on function public.is_photo_path(text, uuid) to authenticated;

alter table public.posts drop constraint posts_photo_path_check;
alter table public.posts
  add constraint posts_photo_path_check
  check (photo_path is null or public.is_photo_path(photo_path, author_id))
  not valid;

drop policy post_photos_insert_own on storage.objects;

create policy post_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-photos'
    and public.is_photo_path(name, (select auth.uid()))
    and (select public.is_member())
  );
