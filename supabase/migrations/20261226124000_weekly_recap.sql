-- The Mirror: the weekly recap card at the top of the feed (docs/features/feed.md, D-59).
--
-- When publish_weekly_report() stores a week, a trigger on weekly_reports writes one post of kind
-- 'recap' with the week's awards. publish_weekly_report() itself and its schedule are untouched.
-- The recap has no author (author_id is empty), so it credits nobody and notifies nobody: a member
-- who reacts or comments is not "self-notified", and notify_on_post() writes nothing for it because
-- it has no author to compare against. The weekly_report notification already tells the group.
-- Members react to and comment on it through the same tables as any post; only the Ghost can delete it.
--
-- Awards come from behaviour only: check-in days, the stored streak, nights of 7 hours or more,
-- reactions on posts, and days over the steps target. Never body metrics, never appearance ratings.
-- Winners are stored by display name, as a snapshot, like the report itself.

-- The awards for one published week, from its stored payload and the week's own activity. Returns a
-- JSON array in display order; an award nobody earned is left out. Internal.
--
-- Ties: everyone on the best value shares the award. An award is left out when its best value is
-- below the minimum (1, or 2 weeks for the streak) or when the winners would be every member, so
-- nobody stands out. The roast, couch_mvp, goes to the fewest days over the steps target and is
-- left out when everyone is level.
create function public.weekly_awards(p_week date, p_payload jsonb)
returns jsonb
language sql
stable
set search_path = ''
as $$
  with members as (
    select
      (e.value ->> 'user_id')::uuid as user_id,
      e.value ->> 'display_name' as display_name,
      (e.value ->> 'sleep_days')::integer as sleep_days,
      (e.value ->> 'steps_days')::integer as steps_days,
      (e.value ->> 'streak')::integer as streak
    from jsonb_array_elements(p_payload) as e(value)
  ),
  checkin_days as (
    select m.user_id, count(distinct c.day)::integer as days
    from members m
    left join public.daily_checkins c
      on c.user_id = m.user_id and c.day >= p_week and c.day < p_week + 7
    group by m.user_id
  ),
  -- Reactions from other people on each of a member's posts made that IST week, and the best post.
  post_hype as (
    select p.author_id as user_id, p.id as post_id, count(r.user_id)::integer as reactions
    from public.posts p
    join members m on m.user_id = p.author_id
    left join public.reactions r on r.post_id = p.id and r.user_id <> p.author_id
    where p.kind in ('update', 'showing_off', 'checkin', 'poll')
      and (p.created_at at time zone 'Asia/Kolkata')::date >= p_week
      and (p.created_at at time zone 'Asia/Kolkata')::date < p_week + 7
    group by p.author_id, p.id
  ),
  best_post as (
    select distinct on (h.user_id) h.user_id, h.post_id, h.reactions
    from post_hype h
    order by h.user_id, h.reactions desc, h.post_id
  ),
  scores as (
    select 'most_consistent' as award, 1 as sort, m.user_id, m.display_name,
           c.days as value, null::uuid as post_id, 1 as minimum, true as highest
    from members m join checkin_days c on c.user_id = m.user_id
    union all
    select 'streak_keeper', 2, m.user_id, m.display_name, coalesce(m.streak, 0), null, 2, true
    from members m
    union all
    select 'sleep_champion', 3, m.user_id, m.display_name, coalesce(m.sleep_days, 0), null, 1, true
    from members m
    union all
    select 'most_hyped', 4, m.user_id, m.display_name, coalesce(b.reactions, 0), b.post_id, 1, true
    from members m left join best_post b on b.user_id = m.user_id
    union all
    select 'couch_mvp', 5, m.user_id, m.display_name, coalesce(m.steps_days, 0), null, 0, false
    from members m
  ),
  best as (
    select s.award, s.sort,
           case when bool_and(s.highest) then max(s.value) else min(s.value) end as value
    from scores s
    group by s.award, s.sort
  ),
  winners as (
    select s.award, s.sort, b.value,
           count(*) over (partition by s.award) as winner_count,
           s.user_id, s.display_name, s.post_id, s.minimum, s.highest
    from scores s
    join best b on b.award = s.award and b.value = s.value
  ),
  kept as (
    select w.*
    from winners w
    where w.winner_count < (select count(*) from members)
      and (not w.highest or w.value >= w.minimum)
  )
  select coalesce(
    jsonb_agg(a.award_row order by a.sort),
    '[]'::jsonb
  )
  from (
    select
      k.sort,
      jsonb_build_object(
        'award', k.award,
        'value', k.value,
        'winners', jsonb_agg(
          jsonb_strip_nulls(jsonb_build_object('name', k.display_name, 'post_id', k.post_id))
          order by k.display_name, k.user_id
        )
      ) as award_row
    from kept k
    group by k.award, k.sort, k.value
  ) a
$$;

-- Writes the recap when a week is published. Only for a week that has just ended: a report stored
-- later for an old week (by hand, or from an import) must not put an old recap at the top of the feed.
create function public.create_weekly_recap()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.week_start < public.ist_today() - 14 then
    return new;
  end if;
  insert into public.posts (kind, recap_week, recap_awards)
    values ('recap', new.week_start, public.weekly_awards(new.week_start, new.payload))
    on conflict (recap_week) where recap_week is not null do nothing;
  return new;
end;
$$;

create trigger weekly_reports_recap
  after insert on public.weekly_reports
  for each row execute function public.create_weekly_recap();

revoke all on function public.weekly_awards(date, jsonb) from public, anon, authenticated, service_role;
revoke all on function public.create_weekly_recap() from public, anon, authenticated;
