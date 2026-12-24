-- Two reads for the Progress page that return only the caller's own numbers.
--
-- own_report_weeks: the caller's own line from each published weekly report. Progress used to
-- download 52 full reports, with every member's line, and keep only its own; now the database
-- returns just that line.
--
-- my_received_ratings: the Showing Off ratings the caller received, as one row per post with the
-- average of each category. Individual ratings are readable only through functions
-- (post_ratings_for shows every rater to the group); this one hides the raters entirely, so it
-- adds no new exposure, and it returns nothing about anyone else's posts.

create function public.own_report_weeks(p_limit int default 52)
returns table (
  week_start date,
  sleep_days integer,
  workout_days integer,
  steps_days integer,
  targets_hit integer,
  streak integer
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can see their own weeks' using errcode = 'insufficient_privilege';
  end if;
  if p_limit is null or p_limit not between 1 and 104 then
    raise exception 'the limit must be from 1 to 104' using errcode = 'check_violation';
  end if;
  return query
    select
      r.week_start,
      (line ->> 'sleep_days')::integer,
      (line ->> 'workout_days')::integer,
      (line ->> 'steps_days')::integer,
      (line ->> 'targets_hit')::integer,
      (line ->> 'streak')::integer
    from public.weekly_reports r
    cross join lateral jsonb_array_elements(r.payload) as line
    where line ->> 'user_id' = (select auth.uid())::text
    order by r.week_start desc
    limit p_limit;
end;
$$;

-- Only current members' ratings count, as in post_ratings_for. A post nobody has rated yet has no row.
create function public.my_received_ratings(p_limit int default 200)
returns table (
  post_id uuid,
  posted_at timestamptz,
  rated_count integer,
  avg_face_skin numeric,
  avg_hair numeric,
  avg_presentation numeric
)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can see their own ratings' using errcode = 'insufficient_privilege';
  end if;
  if p_limit is null or p_limit not between 1 and 500 then
    raise exception 'the limit must be from 1 to 500' using errcode = 'check_violation';
  end if;
  return query
    select
      p.id,
      p.created_at,
      count(r.rater_id)::integer,
      round(avg(r.face_skin), 1),
      round(avg(r.hair), 1),
      round(avg(r.presentation), 1)
    from public.posts p
    join public.post_ratings r on r.post_id = p.id
    join public.memberships m on m.user_id = r.rater_id
    where p.author_id = (select auth.uid()) and p.kind = 'showing_off'
    group by p.id, p.created_at
    order by p.created_at desc, p.id desc
    limit p_limit;
end;
$$;

revoke all on function public.own_report_weeks(int), public.my_received_ratings(int)
  from public, anon, authenticated;
grant execute on function public.own_report_weeks(int), public.my_received_ratings(int)
  to authenticated;
