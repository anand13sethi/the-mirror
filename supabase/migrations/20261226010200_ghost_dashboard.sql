-- The Mirror: the Ghost's dashboard and an admin action log.
--
-- 1. `admin_actions`: who did what to whom and when, written only by the admin functions (and by a
--    trigger when the Ghost deletes a post). Only the Ghost reads it. Targets are display-name
--    snapshots, so a line stays readable after the member or post is gone.
-- 2. `ghost_member_overview()`: per member, dates and counts the Ghost needs to see who has gone quiet.
--    No body metrics, no endpoints, no emails.
-- 3. `ghost_missed_report_weeks()` and `admin_publish_missed_report(week)`: publish a weekly report
--    that was missed. The wrapper only adds the admin check and a log line; publishing itself is
--    `publish_weekly_report`, which stores a week once and does nothing the second time.
-- Same privilege pattern as the other migrations: nothing is granted until it is named.

-- ---------------------------------------------------------------------------------------------
-- The log
-- ---------------------------------------------------------------------------------------------

create table public.admin_actions (
  id uuid primary key default gen_random_uuid(),
  -- The Ghost who acted. Kept (as null) if that account is deleted, so the line survives.
  actor_id uuid references public.profiles (id) on delete set null,
  action text not null
    constraint admin_actions_action_check
    check (action in ('admit', 'remove', 'delete_post', 'publish_report')),
  -- A display name, "post by <name>" or "week of <date>": text, so it outlives what it names.
  target text not null
    constraint admin_actions_target_check check (char_length(target) between 1 and 120),
  created_at timestamptz not null default now()
);
create index admin_actions_created_at_idx on public.admin_actions (created_at desc);
create index admin_actions_actor_id_idx on public.admin_actions (actor_id);

alter table public.admin_actions enable row level security;
revoke all on public.admin_actions from anon, authenticated;
grant select on public.admin_actions to authenticated;

-- No insert, update or delete policy and no write grant: only the functions below write.
create policy admin_actions_select on public.admin_actions for select to authenticated
  using ((select public.is_admin()));

-- Internal: records one line for the caller. Called by the admin functions, never by clients.
create function public.log_admin_action(p_action text, p_target text)
returns void
language sql
security definer
set search_path = ''
as $$
  insert into public.admin_actions (actor_id, action, target)
    values ((select auth.uid()), p_action, left(p_target, 120))
$$;

revoke all on function public.log_admin_action(text, text) from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- The existing admin functions now log what they did
-- ---------------------------------------------------------------------------------------------

create or replace function public.admin_admit_member(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  added integer;
begin
  if not public.is_admin() then
    raise exception 'only an admin can admit members' using errcode = 'insufficient_privilege';
  end if;
  if exists (select 1 from public.memberships m where m.user_id = target) then
    return;
  end if;
  if not exists (select 1 from public.app_admins a where a.user_id = target)
    and (target is null or target not in (select public.waiting_account_ids()))
  then
    raise exception 'that account is not waiting for approval' using errcode = 'check_violation';
  end if;
  insert into public.memberships (user_id, admitted_by)
    values (target, (select auth.uid()))
    on conflict (user_id) do nothing;
  get diagnostics added = row_count;
  if added = 1 then
    perform public.log_admin_action(
      'admit',
      coalesce((select p.display_name from public.profiles p where p.id = target), 'Member')
    );
  end if;
end;
$$;

create or replace function public.admin_remove_member(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  removed integer;
  removed_name text;
begin
  if not public.is_admin() then
    raise exception 'only an admin can remove members' using errcode = 'insufficient_privilege';
  end if;
  select p.display_name into removed_name from public.profiles p where p.id = target;
  delete from public.memberships where user_id = target;
  get diagnostics removed = row_count;
  if removed = 1 then
    perform public.log_admin_action('remove', coalesce(removed_name, 'Member'));
  end if;
end;
$$;

-- The Ghost deleting a post (from the console, or any other way the admin policy allows) is logged.
-- A member deleting their own post, the nightly purge and a cascade from a deleted account run with
-- no admin session, so they write nothing.
create function public.log_admin_post_delete()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if public.is_admin() then
    perform public.log_admin_action(
      'delete_post',
      'post by ' || coalesce(
        (select p.display_name from public.profiles p where p.id = old.author_id),
        'a former member'
      )
    );
  end if;
  return old;
end;
$$;

revoke all on function public.log_admin_post_delete() from public, anon, authenticated;

create trigger posts_log_admin_delete
  after delete on public.posts
  for each row execute function public.log_admin_post_delete();

-- ---------------------------------------------------------------------------------------------
-- The member overview
-- ---------------------------------------------------------------------------------------------

-- One row per current member. `checkin_days_14` is how many of the last 14 IST days (today included)
-- have a daily check-in. `notifications_on` is true when either notification preference is on (no
-- row counts as on). `push_enabled` says only whether a phone is set up for push, never where.
create function public.ghost_member_overview()
returns table (
  user_id uuid,
  display_name text,
  last_post_at timestamptz,
  last_checkin_day date,
  checkin_days_14 integer,
  notifications_on boolean,
  push_enabled boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can see the member overview'
      using errcode = 'insufficient_privilege';
  end if;
  return query
    select
      m.user_id,
      p.display_name,
      (select max(po.created_at) from public.posts po
        where po.author_id = m.user_id and po.kind <> 'checkin'),
      (select max(c.day) from public.daily_checkins c where c.user_id = m.user_id),
      (select count(*) from public.daily_checkins c
        where c.user_id = m.user_id
          and c.day > public.ist_today() - 14
          and c.day <= public.ist_today())::integer,
      coalesce((select np.activity or np.nudges from public.notification_preferences np
        where np.user_id = m.user_id), true),
      exists (select 1 from public.push_subscriptions s where s.user_id = m.user_id)
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    order by p.display_name, m.user_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Missed weekly reports
-- ---------------------------------------------------------------------------------------------

-- Finished weeks, newest first, that have no published report. Only weeks from the first week with a
-- daily check-in count, and only the last 12 are listed.
create function public.ghost_missed_report_weeks()
returns setof date
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can see missed reports' using errcode = 'insufficient_privilege';
  end if;
  return query
    select w.week
    from (
      select public.current_report_week() - 7 * n as week from generate_series(1, 12) as n
    ) w
    where w.week >= (select public.week_start(min(c.day)) from public.daily_checkins c)
      and not exists (select 1 from public.weekly_reports r where r.week_start = w.week)
    order by w.week desc;
end;
$$;

-- Publishes the report of a finished week that has none. Returns true when this call stored it; a
-- week that already has a report, asked again, is left alone and returns false.
create function public.admin_publish_missed_report(p_week date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored boolean;
begin
  if not public.is_admin() then
    raise exception 'only an admin can publish a report' using errcode = 'insufficient_privilege';
  end if;
  if p_week is null or p_week >= public.current_report_week() then
    raise exception 'only a finished week can be published late' using errcode = 'check_violation';
  end if;
  stored := public.publish_weekly_report(p_week);
  if stored then
    perform public.log_admin_action('publish_report', 'week of ' || p_week::text);
  end if;
  return stored;
end;
$$;

revoke all on function
  public.ghost_member_overview(), public.ghost_missed_report_weeks(),
  public.admin_publish_missed_report(date)
  from public, anon, authenticated;

grant execute on function
  public.ghost_member_overview(), public.ghost_missed_report_weeks(),
  public.admin_publish_missed_report(date)
  to authenticated;
