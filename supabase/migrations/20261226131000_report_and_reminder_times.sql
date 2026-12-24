-- The Mirror: the new evening schedule (docs/product-notes.md, D-64).
--   23:00 IST  the one daily check-in reminder (it was 22:00)
--   23:55 IST  today's check-in closes (20261226130000_checkin_cutoff.sql) and, on Sunday, the
--              weekly report publishes (it was 23:00)
-- The report is published at the same minute the check-in window closes, so it waits for every
-- check-in that could still be saved. Both times come from checkin_closes_at, so they cannot drift.

-- Same as before, except the week is over when its Sunday's check-in window has closed (23:55 IST)
-- instead of at 23:00. create or replace keeps the privileges: no client can call it.
create or replace function public.publish_weekly_report(p_week date)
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
  if now() < public.checkin_closes_at(p_week + 6) then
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

-- Reschedules the two jobs. pg_cron runs in UTC and IST is UTC+5:30: 17:30 UTC is 23:00 IST, and
-- 18:25 UTC on Sunday is 23:55 IST, on the day current_report_week() names the week of. Scheduling
-- a name that already exists replaces that job's schedule, so nothing is duplicated. Skipped where
-- pg_cron is not installed (the PGlite tests).
-- pg-cron:begin
do $$
begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('checkin-reminders', '30 17 * * *', 'select public.send_checkin_reminders()');
    perform cron.schedule(
      'publish-weekly-report',
      '25 18 * * 0',
      'select public.publish_weekly_report(public.current_report_week())'
    );
  end if;
end $$;
-- pg-cron:end
