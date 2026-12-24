-- The Mirror: three small reads for Home (docs/features/checkins.md, weekly-report.md, D-66 to D-68).
--   checked_in_today()      who has saved today's check-in: a name and a yes or no, never a value
--   weekly_live_standings() this week so far, from the same counting as the published report
--   home_counts()           the four small numbers Home shows, in one request
-- All three are for members and the Ghost, security definer with an empty search_path, and revoked
-- from public and anon. Nothing here reads a body metric or an email.

-- Today's (IST) check-in, as a fact per member: saved or not. The same fact the check-in post in
-- the feed already shows, so it tells members nothing new. No sleep, workout or steps are returned.
create function public.checked_in_today()
returns table (user_id uuid, display_name text, checked_in boolean)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see who checked in'
      using errcode = 'insufficient_privilege';
  end if;
  return query
    select
      m.user_id,
      p.display_name,
      exists (
        select 1 from public.daily_checkins d
        where d.user_id = m.user_id and d.day = public.ist_today()
      )
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    order by p.display_name, m.user_id;
end;
$$;

-- This week so far: the counts of weekly_metrics_for for the IST week that contains today, the
-- function the published report is built from, so the rules are not written twice. Sleep, workout
-- and steps only. Same read rule as weekly_reports: members and the Ghost.
create function public.weekly_live_standings()
returns table (
  user_id uuid,
  display_name text,
  sleep_days integer,
  workout_days integer,
  steps_days integer,
  targets_hit integer,
  score numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see the standings'
      using errcode = 'insufficient_privilege';
  end if;
  return query
    select w.user_id, w.display_name, w.sleep_days, w.workout_days, w.steps_days, w.targets_hit,
      w.score
    from public.weekly_metrics_for(public.week_start(public.ist_today())) w
    order by w.targets_hit desc, w.score desc, w.display_name, w.user_id;
end;
$$;

-- The four numbers Home shows, in one call instead of four lists:
--   waiting_count         people at the door (the waiting list; calls waiting_accounts())
--   open_vote_count       open proposals the caller has not voted on (members only)
--   pending_rating_count  Showing Off posts the caller has not rated (members only, at most 50)
--   unread_count          the caller's unread notifications (members only)
-- The Ghost gets the waiting count and zeros. It reuses the existing functions instead of copying
-- their rules, so a change to who counts as waiting applies here too.
create function public.home_counts()
returns table (
  waiting_count integer,
  open_vote_count integer,
  pending_rating_count integer,
  unread_count integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  caller_is_member boolean := public.is_member();
  waiting integer;
  votes integer := 0;
  ratings integer := 0;
  unread integer := 0;
begin
  if not (caller_is_member or public.is_admin()) then
    raise exception 'only members and admins can see these counts'
      using errcode = 'insufficient_privilege';
  end if;

  select count(*)::integer into waiting from public.waiting_accounts();

  if caller_is_member then
    select count(*)::integer into votes
      from public.membership_proposal_list() l
      where l.status = 'pending' and l.my_vote is null;
    select count(*)::integer into ratings from public.pending_ratings(50);
    select count(*)::integer into unread
      from public.notifications n
      where n.recipient_id = (select auth.uid()) and n.read_at is null;
  end if;

  return query select waiting, votes, ratings, unread;
end;
$$;

revoke all on function
  public.checked_in_today(), public.weekly_live_standings(), public.home_counts()
  from public, anon, authenticated;

grant execute on function
  public.checked_in_today(), public.weekly_live_standings(), public.home_counts()
  to authenticated;
