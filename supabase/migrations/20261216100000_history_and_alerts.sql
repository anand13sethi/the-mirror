-- Remaining features and the retention rule.
--
-- 1. Sleep: any number of hours is accepted (zero or more). A day is a sleep hit at 7 hours or more,
--    which the weekly report and the Progress targets already count; that rule is unchanged.
-- 2. A new notification kind, 'rating': a member is told when someone rates one of their posts.
-- 3. A notification to every current member when a weekly report is published.
-- 4. Retention: history older than one year is deleted every night. Nothing here keeps a copy.
--    Photos in storage are not removed by this migration (see docs/database.md, "Retention").

-- ---------------------------------------------------------------------------------------------
-- 1. Sleep hours: any zero or positive number. The column itself still holds up to 99.99 hours.
-- ---------------------------------------------------------------------------------------------

alter table public.daily_checkins drop constraint if exists daily_checkins_sleep_hours_check;
alter table public.daily_checkins
  add constraint daily_checkins_sleep_hours_check check (sleep_hours >= 0);

-- ---------------------------------------------------------------------------------------------
-- 2. The 'rating' notification kind
-- ---------------------------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (
    kind in (
      'reaction', 'comment', 'proposal', 'decision', 'weekly_report',
      'checkin_reminder', 'weigh_in_reminder', 'rating'
    )
  );

-- A rating tells the author of the post, once per rater and post (the rating row itself is unique
-- per rater and post, and a changed rating is an update, which does not fire this insert trigger).
-- Ratings are not notifications to the rater, and nobody is told about their own rating.
create function public.notify_on_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;
  if post_author is not null
    and post_author <> new.rater_id
    and public.wants_notification(post_author, 'activity')
  then
    insert into public.notifications (recipient_id, kind, subject_id, actor_id)
      values (post_author, 'rating', new.post_id, new.rater_id);
  end if;
  return new;
end;
$$;

create trigger post_ratings_notify
  after insert on public.post_ratings
  for each row execute function public.notify_on_rating();

-- ---------------------------------------------------------------------------------------------
-- 3. A weekly report notifies every current member who has activity notifications on
-- ---------------------------------------------------------------------------------------------

create function public.notify_on_weekly_report()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, kind, subject_id, actor_id)
  select m.user_id, 'weekly_report', null, null
    from public.memberships m
    where public.wants_notification(m.user_id, 'activity');
  return new;
end;
$$;

create trigger weekly_reports_notify
  after insert on public.weekly_reports
  for each row execute function public.notify_on_weekly_report();

-- ---------------------------------------------------------------------------------------------
-- 4. Retention: delete history older than one year, in IST
-- ---------------------------------------------------------------------------------------------

-- Deletes every row of history whose date is more than one year before p_today (IST):
--   posts (and their reactions, comments and peer ratings, by cascade),
--   daily check-ins (and any post made from one, by cascade),
--   body check-ins, weekly reports, notifications, and membership proposals (and their votes).
-- Members, profiles, admins and preferences are not history and are kept.
-- Returns how many rows of each kind were removed, so the owner can see what a run did.
-- Not callable by clients: only the scheduled job (and the owner, in SQL) runs it.
create function public.purge_expired_history(p_today date default public.ist_today())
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
    'weekly_reports', n_reports,
    'notifications', n_notifications,
    'membership_proposals', n_proposals,
    'cutoff_day', cutoff_day
  );
end;
$$;

revoke all on function public.purge_expired_history(date) from public, anon, authenticated;
revoke all on function public.notify_on_rating() from public, anon, authenticated;
revoke all on function public.notify_on_weekly_report() from public, anon, authenticated;

-- Nightly at 02:00 IST (20:30 UTC). Guarded like the other schedules: skipped where pg_cron is not
-- installed, for example in the PGlite tests. Scheduling again with the same name replaces the job.
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'purge-expired-history',
      '30 20 * * *',
      'select public.purge_expired_history()'
    );
  end if;
end $$;
