-- Photo cleanup: a photo file is removed from storage when its post is deleted, however the post
-- goes (a member deletes it, the Ghost deletes it, the one-year purge removes it, or the author's
-- account is deleted). The database cannot call the Storage API, so it records the path in
-- `photo_removals`, and the `cleanup-photos` Edge Function removes the file and then the record.
-- Nothing a client can read or write is involved.

create table public.photo_removals (
  path text primary key,
  queued_at timestamptz not null default now()
);

alter table public.photo_removals enable row level security;
-- No policy: no client can read or write this table. Only the service role (the Edge Function) does.
revoke all on public.photo_removals from public, anon, authenticated, service_role;
-- The Edge Function only reads the oldest rows and deletes the ones it has removed. No insert: the
-- trigger (below) is the only writer.
grant select, delete on public.photo_removals to service_role;

-- Every deleted post with a photo queues the photo's path. The same path is queued once.
create function public.queue_photo_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if old.photo_path is not null then
    insert into public.photo_removals (path) values (old.photo_path)
      on conflict (path) do nothing;
  end if;
  return old;
end;
$$;

revoke all on function public.queue_photo_removal() from public, anon, authenticated;

create trigger posts_queue_photo_removal
  after delete on public.posts
  for each row execute function public.queue_photo_removal();
