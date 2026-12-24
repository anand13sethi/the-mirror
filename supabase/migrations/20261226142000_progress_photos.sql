-- Private progress photos: an optional weekly photo that only its owner can see. Not the group, and
-- not the Ghost: there is no admin policy anywhere below. The file lives in its own private bucket,
-- under `<own user id>/<uuid>.(webp|jpg|png)`, and `progress_photos` records which week it is for.
--
-- A deleted row queues its file for removal in `photo_removals` (see 20261216120000_photo_cleanup.sql),
-- which now says which bucket the file is in, and the one-year purge removes old rows.

-- ---------------------------------------------------------------------------------------------
-- The bucket and its policies: the owner only, and only the strict path.
-- ---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('progress-photos', 'progress-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy progress_photos_select_own on storage.objects for select to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

create policy progress_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'progress-photos'
    and name ~ (
      '^' || (select auth.uid())::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$'
    )
    and (select public.is_member())
  );

create policy progress_photos_delete_own on storage.objects for delete to authenticated
  using (
    bucket_id = 'progress-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );

-- ---------------------------------------------------------------------------------------------
-- The table: one photo per person per week, readable and writable by its owner only.
-- ---------------------------------------------------------------------------------------------

create table public.progress_photos (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null default public.week_start(public.ist_today())
    constraint progress_photos_week_start_check check (week_start = public.week_start(week_start)),
  path text not null unique,
  created_at timestamptz not null default now(),
  constraint progress_photos_one_per_week_key unique (user_id, week_start),
  constraint progress_photos_path_check check (
    path ~ (
      '^' || user_id::text
      || '/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\.(webp|jpg|png)$'
    )
  )
);
create index progress_photos_user_week_idx on public.progress_photos (user_id, week_start desc);

revoke all on public.progress_photos from public, anon, authenticated;
grant select, delete on public.progress_photos to authenticated;
grant insert (user_id, week_start, path) on public.progress_photos to authenticated;

alter table public.progress_photos enable row level security;

create policy progress_photos_select on public.progress_photos for select to authenticated
  using (user_id = (select auth.uid()));

create policy progress_photos_insert_own_this_week on public.progress_photos for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and week_start = public.week_start(public.ist_today())
    and (select public.is_member())
  );

create policy progress_photos_delete_own on public.progress_photos for delete to authenticated
  using (user_id = (select auth.uid()));

-- ---------------------------------------------------------------------------------------------
-- The cleanup queue takes a second bucket. Existing rows are post photos, which the default keeps.
-- ---------------------------------------------------------------------------------------------

alter table public.photo_removals
  add column bucket text not null default 'post-photos'
  check (bucket in ('post-photos', 'progress-photos'));

create function public.queue_progress_photo_removal()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.photo_removals (path, bucket) values (old.path, 'progress-photos')
    on conflict (path) do nothing;
  return old;
end;
$$;

revoke all on function public.queue_progress_photo_removal() from public, anon, authenticated;

create trigger progress_photos_queue_removal
  after delete on public.progress_photos
  for each row execute function public.queue_progress_photo_removal();

-- ---------------------------------------------------------------------------------------------
-- Retention: the nightly purge also removes progress photos older than a year (their files are
-- queued by the trigger above). The rest of the function is unchanged from
-- 20261216100000_history_and_alerts.sql; create or replace keeps its privileges.
-- ---------------------------------------------------------------------------------------------

create or replace function public.purge_expired_history(p_today date default public.ist_today())
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  cutoff_day date := p_today - interval '1 year';
  cutoff_time timestamptz := (p_today - interval '1 year') at time zone 'Asia/Kolkata';
  n_posts integer;
  n_checkins integer;
  n_body integer;
  n_photos integer;
  n_reports integer;
  n_notifications integer;
  n_proposals integer;
begin
  delete from public.posts where created_at < cutoff_time;
  get diagnostics n_posts = row_count;

  delete from public.daily_checkins where day < cutoff_day;
  get diagnostics n_checkins = row_count;

  delete from public.body_checkins where week_start < cutoff_day;
  get diagnostics n_body = row_count;

  delete from public.progress_photos where week_start < cutoff_day;
  get diagnostics n_photos = row_count;

  delete from public.weekly_reports where week_start < cutoff_day;
  get diagnostics n_reports = row_count;

  delete from public.notifications where created_at < cutoff_time;
  get diagnostics n_notifications = row_count;

  delete from public.membership_proposals where created_at < cutoff_time;
  get diagnostics n_proposals = row_count;

  return jsonb_build_object(
    'posts', n_posts,
    'daily_checkins', n_checkins,
    'body_checkins', n_body,
    'progress_photos', n_photos,
    'weekly_reports', n_reports,
    'notifications', n_notifications,
    'membership_proposals', n_proposals,
    'cutoff_day', cutoff_day
  );
end;
$$;
