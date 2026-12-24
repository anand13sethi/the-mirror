-- Behaviour-based nudges and pokes (docs/features/notifications.md).
--
-- 1. 'streak_risk': on Friday and Saturday at 7 PM IST, a member who still needs more workout days or
--    more steps days to reach this week's targets (3 each) is told. It reuses weekly_metrics_for, the
--    same counting as the weekly report, and does not repeat its rules.
-- 2. 'comeback': at 11 AM IST each day, a member whose last post or check-in was three or more days
--    ago is told once. They are not told again until they have been active and gone quiet again.
--    A member who never posted counts from the day they joined.
-- 3. Poke: a member can nudge a friend who has not checked in today. poke(target) writes a 'poke'
--    notification that names the poker; poke_targets() lists the other members for the Poke button.
--
-- Streak risk and comeback follow the Nudges preference, are sent only to the person concerned, and
-- never name anyone else. A poke follows the target's Nudges preference too (a poke to someone with
-- Nudges off is recorded, so it still uses the poker's one poke for the day, and is not delivered).
-- The kinds themselves were added to the check in 20261226111000_thread_notifications.sql.
-- Same privilege pattern as the other migrations: every function is revoked from public, anon and
-- authenticated before any grant back.

-- ---------------------------------------------------------------------------------------------
-- 1 and 2. Scheduled nudges
-- ---------------------------------------------------------------------------------------------

-- One row per member per IST day, to members still short of the workout or steps target for the IST
-- week that contains p_today. p_today is the day being judged; it is the IST day of the run, and a
-- test can pass another day. Returns how many were written.
create function public.send_streak_risk_nudges(p_today date default public.ist_today())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  written integer;
begin
  -- Only Friday and Saturday: earlier in the week there is still time, and Sunday is too late.
  if extract(isodow from p_today) not in (5, 6) then
    return 0;
  end if;
  insert into public.notifications (recipient_id, kind)
    select w.user_id, 'streak_risk'
    from public.weekly_metrics_for(public.week_start(p_today)) w
    where (w.workout_days < 3 or w.steps_days < 3)
      and not exists (
        select 1 from public.notifications n
        where n.recipient_id = w.user_id
          and n.kind = 'streak_risk'
          and (n.created_at at time zone 'Asia/Kolkata')::date = public.ist_today()
      )
      and public.wants_notification(w.user_id, 'nudges');
  get diagnostics written = row_count;
  return written;
end;
$$;

-- Members with no post and no check-in for three days or more (counted from the day they joined if
-- they never posted), who have not already been told since their last activity.
create function public.send_comeback_nudges(p_today date default public.ist_today())
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  written integer;
begin
  insert into public.notifications (recipient_id, kind)
    select l.user_id, 'comeback'
    from (
      select
        m.user_id,
        -- greatest ignores a null, so a member with no posts or check-ins counts from joining.
        greatest(
          (m.joined_at at time zone 'Asia/Kolkata')::date,
          (select max(d.day) from public.daily_checkins d where d.user_id = m.user_id),
          (select max((p.created_at at time zone 'Asia/Kolkata')::date)
            from public.posts p where p.author_id = m.user_id)
        ) as last_active
      from public.memberships m
    ) l
    where p_today - l.last_active >= 3
      and not exists (
        select 1 from public.notifications n
        where n.recipient_id = l.user_id
          and n.kind = 'comeback'
          and (n.created_at at time zone 'Asia/Kolkata')::date > l.last_active
      )
      and public.wants_notification(l.user_id, 'nudges');
  get diagnostics written = row_count;
  return written;
end;
$$;

-- The schedules. pg_cron runs in UTC: 13:30 UTC on Friday and Saturday is 7 PM IST, and 05:30 UTC is
-- 11 AM IST. This block is skipped where pg_cron is not installed (for example the PGlite test
-- database), so the migration still runs there.
-- pg-cron:begin
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('streak-risk-nudges', '30 13 * * 5,6', 'select public.send_streak_risk_nudges()');
    perform cron.schedule('comeback-nudges', '30 5 * * *', 'select public.send_comeback_nudges()');
  end if;
end $$;
-- pg-cron:end

-- ---------------------------------------------------------------------------------------------
-- 3. Poke
-- ---------------------------------------------------------------------------------------------

-- One row per poker, target and IST day: the primary key is the once-a-day rule. No client reads or
-- writes it; poke() and poke_targets() are the only way in.
create table public.pokes (
  poker_id uuid not null references public.profiles (id) on delete cascade,
  target_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default public.ist_today(),
  created_at timestamptz not null default now(),
  primary key (poker_id, target_id, day),
  constraint pokes_not_self_check check (poker_id <> target_id)
);
create index pokes_target_id_idx on public.pokes (target_id);

alter table public.pokes enable row level security;
revoke all on public.pokes from anon, authenticated;

-- A member pokes a friend who has not checked in today (IST). The Ghost is not a member, so it
-- cannot poke. Refused: poking yourself or a non-member, poking someone who has already checked in,
-- and poking the same person twice in one IST day.
create function public.poke(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  caller uuid := (select auth.uid());
begin
  if not public.is_member() then
    raise exception 'only a member can poke' using errcode = 'insufficient_privilege';
  end if;
  if target is null or target = caller then
    raise exception 'you cannot poke yourself' using errcode = 'invalid_parameter_value';
  end if;
  if not exists (select 1 from public.memberships m where m.user_id = target) then
    raise exception 'only a member can be poked' using errcode = 'invalid_parameter_value';
  end if;
  if exists (
    select 1 from public.daily_checkins d
    where d.user_id = target and d.day = public.ist_today()
  ) then
    raise exception 'they have already checked in today' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from public.pokes k
    where k.poker_id = caller and k.target_id = target and k.day = public.ist_today()
  ) then
    raise exception 'you already poked them today' using errcode = 'unique_violation';
  end if;

  insert into public.pokes (poker_id, target_id) values (caller, target);
  if public.wants_notification(target, 'nudges') then
    insert into public.notifications (recipient_id, kind, actor_id)
      values (target, 'poke', caller);
  end if;
end;
$$;

-- The other members, with what the Poke button needs: whether each has checked in today and whether
-- the caller has already poked them today. Names only. Members only.
create function public.poke_targets()
returns table (
  id uuid,
  display_name text,
  checked_in_today boolean,
  poked_today boolean
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can see this' using errcode = 'insufficient_privilege';
  end if;
  return query
    select
      m.user_id,
      p.display_name,
      exists (
        select 1 from public.daily_checkins d
        where d.user_id = m.user_id and d.day = public.ist_today()
      ),
      exists (
        select 1 from public.pokes k
        where k.poker_id = (select auth.uid()) and k.target_id = m.user_id
          and k.day = public.ist_today()
      )
    from public.memberships m
    join public.profiles p on p.id = m.user_id
    where m.user_id <> (select auth.uid())
    order by m.joined_at, m.user_id;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges
-- ---------------------------------------------------------------------------------------------

revoke all on function
  public.send_streak_risk_nudges(date),
  public.send_comeback_nudges(date),
  public.poke(uuid),
  public.poke_targets()
  from public, anon, authenticated;

-- The app calls only these two. The nudges run as the owner, from pg_cron.
grant execute on function public.poke(uuid), public.poke_targets() to authenticated;
