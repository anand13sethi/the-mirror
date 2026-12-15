-- The Mirror: the weekly report (docs/features/weekly-report.md).
-- A week is Monday to Sunday in IST. Each member gets three day counts (sleep 7 hours or more,
-- workout yes, steps 8 thousand or more), a score, and a streak. The report is published once, at
-- 23:00 IST on Sunday, by pg_cron, and stored as a snapshot. Body metrics are read live and are never
-- scored. Clients read the stored reports and call one read function; they never write.
-- Same privilege pattern as the core schema: no client privilege until granted, every function
-- revoked from public, anon, authenticated and service_role first, then granted back only where needed.

-- ---------------------------------------------------------------------------------------------
-- Table: one snapshot per published week
-- ---------------------------------------------------------------------------------------------

create table public.weekly_reports (
  week_start date primary key check (week_start = public.week_start(week_start)),
  -- One array element per member: user_id, display_name, sleep_days, workout_days, steps_days,
  -- targets_hit, score, streak. Written once by publish_weekly_report and never changed.
  payload jsonb not null check (jsonb_typeof(payload) = 'array'),
  published_at timestamptz not null default now()
);

-- ---------------------------------------------------------------------------------------------
-- Calculations (not callable by clients: they are internal, and the owner runs them)
-- ---------------------------------------------------------------------------------------------

-- The counts for every current member for the IST week that starts on p_week. A day counts once,
-- however many rows it has. Workout: a workout yes on the check-in, or an update post in the
-- 'workout' category on that IST day (the same day counts once). Sleep counts at 7 hours or more
-- (6.9 does not), steps at 8 thousand or more (a blank is a miss). Targets hit: the leaderboard
-- reading, where sleep is met only when all seven days are sleep 7 or more.
-- Score: each part capped at its target, the three averaged, shown as a whole percentage.
create function public.weekly_metrics_for(p_week date)
returns table (
  user_id uuid,
  display_name text,
  sleep_days integer,
  workout_days integer,
  steps_days integer,
  targets_hit integer,
  score numeric
)
language sql
stable
set search_path = ''
as $$
  with day_rows as (
    select c.user_id, c.day, c.sleep_hours, c.workout, c.steps_k
    from public.daily_checkins c
    where c.day >= p_week and c.day < p_week + 7
  ),
  workout_yes as (
    select d.user_id, d.day from day_rows d where d.workout is true
    union
    select p.author_id, (p.created_at at time zone 'Asia/Kolkata')::date
    from public.posts p
    where p.kind = 'update'
      and p.update_category = 'workout'
      and (p.created_at at time zone 'Asia/Kolkata')::date >= p_week
      and (p.created_at at time zone 'Asia/Kolkata')::date < p_week + 7
  ),
  counted as (
    select
      m.user_id,
      pr.display_name,
      (select count(distinct d.day) from day_rows d
        where d.user_id = m.user_id and d.sleep_hours >= 7)::integer as sleep_days,
      (select count(distinct w.day) from workout_yes w
        where w.user_id = m.user_id)::integer as workout_days,
      (select count(distinct d.day) from day_rows d
        where d.user_id = m.user_id and d.steps_k >= 8)::integer as steps_days
    from public.memberships m
    join public.profiles pr on pr.id = m.user_id
  )
  select
    c.user_id,
    c.display_name,
    c.sleep_days,
    c.workout_days,
    c.steps_days,
    ((c.sleep_days = 7)::integer + (c.workout_days >= 3)::integer + (c.steps_days >= 3)::integer)
      as targets_hit,
    round(
      (least(c.sleep_days, 7)::numeric / 7
        + least(c.workout_days, 3)::numeric / 3
        + least(c.steps_days, 3)::numeric / 3) * 100 / 3,
      0
    ) as score
  from counted c
$$;

-- The streak ending at p_week: how many consecutive weeks, counting back from p_week, in which the
-- workout target (3 or more workout days) and the steps target (3 or more steps days) were both hit.
-- Sleep does not count. The look-back is bounded to 104 weeks, so the result is at most 104.
-- Pure SQL over daily_checkins and posts. Internal: publish_weekly_report uses it only as the fallback
-- for a member with no earlier snapshot; otherwise the streak chains from the stored snapshots.
create function public.streak_for(p_user uuid, p_week date)
returns integer
language sql
stable
set search_path = ''
as $$
  with weeks as (
    select g.n, p_week - 7 * g.n as first_day, p_week - 7 * g.n + 7 as after_last
    from generate_series(0, 103) as g(n)
  ),
  qualifying as (
    select
      w.n,
      (
        (select count(*) from (
          select c.day from public.daily_checkins c
          where c.user_id = p_user and c.day >= w.first_day and c.day < w.after_last
            and c.workout is true
          union
          select (p.created_at at time zone 'Asia/Kolkata')::date
          from public.posts p
          where p.author_id = p_user and p.kind = 'update' and p.update_category = 'workout'
            and (p.created_at at time zone 'Asia/Kolkata')::date >= w.first_day
            and (p.created_at at time zone 'Asia/Kolkata')::date < w.after_last
        ) yes_days) >= 3
        and
        (select count(distinct c.day) from public.daily_checkins c
          where c.user_id = p_user and c.day >= w.first_day and c.day < w.after_last
            and c.steps_k >= 8) >= 3
      ) as hit
    from weeks w
  )
  -- The number of weeks before the first one that did not qualify (104 when every week did).
  select coalesce(min(q.n), 104)::integer from qualifying q where not q.hit
$$;

-- The Monday of the IST week that contains today (in IST). pg_cron calls this on Sunday 23:00 IST,
-- so the Monday it returns is the week that is ending.
create function public.current_report_week()
returns date
language sql
stable
set search_path = ''
as $$
  select public.week_start(public.ist_today())
$$;

-- The body metrics for the week that starts on p_week, read live from body_checkins. Each member's
-- weekly baseline is last Monday's weekly entry. A member with no earlier weekly entry at all (the
-- first week) uses the join baseline instead. Weekly change and overall change (against the join
-- baseline) are null when either side is missing. A null is "not logged", never a miss.
create function public.weekly_body_for(p_week date)
returns table (
  user_id uuid,
  display_name text,
  weight_kg numeric,
  waist_cm numeric,
  body_fat_pct numeric,
  prev_weight_kg numeric,
  prev_waist_cm numeric,
  prev_body_fat_pct numeric,
  weight_change_kg numeric,
  waist_change_cm numeric,
  body_fat_change_pct numeric,
  weight_overall_change_kg numeric,
  waist_overall_change_cm numeric,
  body_fat_overall_change_pct numeric
)
language sql
stable
set search_path = ''
as $$
  with people as (
    select m.user_id, pr.display_name
    from public.memberships m
    join public.profiles pr on pr.id = m.user_id
  ),
  this_week as (
    select b.user_id, b.weight_kg, b.waist_cm, b.body_fat_pct
    from public.body_checkins b
    where not b.is_join and b.week_start = p_week
  ),
  last_week as (
    select b.user_id, b.weight_kg, b.waist_cm, b.body_fat_pct
    from public.body_checkins b
    where not b.is_join and b.week_start = p_week - 7
  ),
  earlier as (
    select distinct b.user_id
    from public.body_checkins b
    where not b.is_join and b.week_start < p_week
  ),
  joined as (
    select b.user_id, b.weight_kg, b.waist_cm, b.body_fat_pct
    from public.body_checkins b
    where b.is_join
  ),
  baseline as (
    select
      p.user_id,
      case when lw.user_id is not null then lw.weight_kg
           when e.user_id is null then j.weight_kg end as weight_kg,
      case when lw.user_id is not null then lw.waist_cm
           when e.user_id is null then j.waist_cm end as waist_cm,
      case when lw.user_id is not null then lw.body_fat_pct
           when e.user_id is null then j.body_fat_pct end as body_fat_pct
    from people p
    left join last_week lw on lw.user_id = p.user_id
    left join earlier e on e.user_id = p.user_id
    left join joined j on j.user_id = p.user_id
  )
  select
    p.user_id,
    p.display_name,
    tw.weight_kg,
    tw.waist_cm,
    tw.body_fat_pct,
    bl.weight_kg,
    bl.waist_cm,
    bl.body_fat_pct,
    tw.weight_kg - bl.weight_kg,
    tw.waist_cm - bl.waist_cm,
    tw.body_fat_pct - bl.body_fat_pct,
    tw.weight_kg - jn.weight_kg,
    tw.waist_cm - jn.waist_cm,
    tw.body_fat_pct - jn.body_fat_pct
  from people p
  left join this_week tw on tw.user_id = p.user_id
  left join baseline bl on bl.user_id = p.user_id
  left join joined jn on jn.user_id = p.user_id
$$;

-- ---------------------------------------------------------------------------------------------
-- Functions for signed-in members and the Ghost
-- ---------------------------------------------------------------------------------------------

-- The body metrics for a week (see weekly_body_for). Members and the Ghost only.
create function public.weekly_report_body(p_week date)
returns table (
  user_id uuid,
  display_name text,
  weight_kg numeric,
  waist_cm numeric,
  body_fat_pct numeric,
  prev_weight_kg numeric,
  prev_waist_cm numeric,
  prev_body_fat_pct numeric,
  weight_change_kg numeric,
  waist_change_cm numeric,
  body_fat_change_pct numeric,
  weight_overall_change_kg numeric,
  waist_overall_change_cm numeric,
  body_fat_overall_change_pct numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see the weekly report'
      using errcode = 'insufficient_privilege';
  end if;
  if p_week is null or public.week_start(p_week) <> p_week then
    raise exception 'the week must start on a Monday' using errcode = 'check_violation';
  end if;
  return query select * from public.weekly_body_for(p_week);
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Publishing: the snapshot, written once per week, by pg_cron (not by clients)
-- ---------------------------------------------------------------------------------------------

-- Stores the snapshot for the week that starts on p_week, unless one already exists (then nothing
-- changes). Returns true when this call stored it. It refuses to run early: the week is over only
-- at 23:00 IST on its Sunday. The check runs for every caller, so even the owner cannot publish a
-- week early by mistake.
create function public.publish_weekly_report(p_week date)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
declare
  stored integer;
begin
  if p_week is null or public.week_start(p_week) <> p_week then
    raise exception 'the week must start on a Monday' using errcode = 'check_violation';
  end if;
  if now() < ((p_week + 6) + time '23:00') at time zone 'Asia/Kolkata' then
    raise exception 'the week is not over yet' using errcode = 'check_violation';
  end if;

  -- The streak is fixed here, at publish time, and chains from the published snapshots. A week that
  -- misses the streak condition stores 0. A week that qualifies stores the previous snapshot's streak
  -- for the member plus 1. A member with no earlier snapshot falls back to streak_for, once.
  with snapshot as (
    select
      w.user_id,
      w.display_name,
      w.sleep_days,
      w.workout_days,
      w.steps_days,
      w.targets_hit,
      w.score,
      case
        when w.workout_days < 3 or w.steps_days < 3 then 0
        when prev.streak is not null then prev.streak + 1
        else public.streak_for(w.user_id, p_week)
      end as streak
    from public.weekly_metrics_for(p_week) w
    left join lateral (
      select (e.value ->> 'streak')::integer as streak
      from public.weekly_reports r
      cross join lateral jsonb_array_elements(r.payload) as e(value)
      where r.week_start < p_week
        and e.value ->> 'user_id' = w.user_id::text
      order by r.week_start desc
      limit 1
    ) prev on true
  )
  insert into public.weekly_reports (week_start, payload)
  select
    p_week,
    coalesce(
      jsonb_agg(
        jsonb_build_object(
          'user_id', s.user_id,
          'display_name', s.display_name,
          'sleep_days', s.sleep_days,
          'workout_days', s.workout_days,
          'steps_days', s.steps_days,
          'targets_hit', s.targets_hit,
          'score', s.score,
          'streak', s.streak
        )
        order by s.display_name, s.user_id
      ),
      '[]'::jsonb
    )
  from snapshot s
  on conflict (week_start) do nothing;

  get diagnostics stored = row_count;
  return stored = 1;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges and row level security
-- ---------------------------------------------------------------------------------------------

revoke all on function
  public.weekly_metrics_for(date), public.streak_for(uuid, date), public.current_report_week(),
  public.weekly_body_for(date), public.weekly_report_body(date),
  public.publish_weekly_report(date)
  from public, anon, authenticated, service_role;

grant execute on function public.weekly_report_body(date) to authenticated;

revoke all on public.weekly_reports from anon, authenticated;
grant select on public.weekly_reports to authenticated;

alter table public.weekly_reports enable row level security;

-- Members and the Ghost read the reports. There is no insert, update or delete policy, and no
-- write grant: publishing is done only by publish_weekly_report, through pg_cron.
create policy weekly_reports_select on public.weekly_reports for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

-- ---------------------------------------------------------------------------------------------
-- Scheduled publishing. Sunday 23:00 IST is 17:30 UTC on Sunday, and pg_cron reads the schedule in
-- UTC. The command takes no argument: current_report_week() gives the Monday of the week that ends
-- that Sunday. The block only runs where pg_cron is installed (it is skipped in the PGlite tests).
-- The command holds no secrets and no project references.
-- ---------------------------------------------------------------------------------------------

do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule(
      'publish-weekly-report',
      '30 17 * * 0',
      'select public.publish_weekly_report(public.current_report_week())'
    );
  end if;
end $$;
