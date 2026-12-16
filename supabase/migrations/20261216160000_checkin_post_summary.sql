-- What was checked in, on the check-in post.
--
-- A check-in post used to have an empty body, so the feed said only "Daily check-in". Now the post's
-- body is written from the check-in when it is saved, and it never changes after that. Two lines:
--
--   Sleep 7.5h · Worked out · 8.5K steps
--   Wins: a proper night of sleep, you actually trained, 8K+ steps, the legs did the talking. Respect.
--
-- Line one is what was logged; a blank reads "not logged". Line two is one sentence: the wins (in an
-- appreciative tone) and the losses (in a roasting one). The targets are the weekly ones, the same
-- as the Progress screen: sleep 7 hours or more, workout yes, steps 8 thousand or more. A blank counts
-- as a miss, as it does everywhere else. The closing line is picked from the check-in's id, so one
-- check-in always reads the same way.
--
-- 1. The text, from the check-in's own values
-- 2. The trigger writes it when the check-in is saved
-- 3. Existing check-in posts get their text, and the rule that a check-in post has no body is dropped

-- ---------------------------------------------------------------------------------------------
-- 1. The text
-- ---------------------------------------------------------------------------------------------

create function public.checkin_summary(
  p_id uuid,
  p_sleep_hours numeric,
  p_workout boolean,
  p_steps_k numeric
)
returns text
language plpgsql
immutable
set search_path = ''
as $$
declare
  wins text[] := '{}';
  losses text[] := '{}';
  -- 1, 2 or 3, from the id: stable for one check-in.
  pick integer := (hashtext(p_id::text) & 2147483647) % 3 + 1;
  stats text;
  verdict text;
begin
  stats := array_to_string(array[
    case when p_sleep_hours is null then 'Sleep not logged'
      else 'Sleep ' || trim_scale(p_sleep_hours) || 'h' end,
    case when p_workout is null then 'Workout not logged'
      when p_workout then 'Worked out'
      else 'No workout' end,
    case when p_steps_k is null then 'Steps not logged'
      else trim_scale(p_steps_k) || 'K steps' end
  ], ' · ');

  -- Each target adds one clause: a win (appreciation) or a loss (roast).
  if p_sleep_hours is null then
    losses := array_append(losses, 'sleep not logged, the bed is suspicious');
  elsif p_sleep_hours >= 7 then
    wins := array_append(wins, 'a proper night of sleep');
  else
    losses := array_append(losses, 'under 7 hours, the bed has filed a complaint');
  end if;

  if p_workout is null then
    losses := array_append(losses, 'workout not logged, the gym is asking questions');
  elsif p_workout then
    wins := array_append(wins, 'you actually trained');
  else
    losses := array_append(losses, 'no workout, the gym sent a search party');
  end if;

  if p_steps_k is null then
    losses := array_append(losses, 'steps not logged, the counter is sulking');
  elsif p_steps_k >= 8 then
    wins := array_append(wins, '8K+ steps, the legs did the talking');
  else
    losses := array_append(losses, 'under 8K steps, the chair has all the love');
  end if;

  if cardinality(losses) = 0 then
    verdict := 'Wins: ' || array_to_string(wins, ', ') || '. '
      || (array['Respect.', 'Legend behaviour.', 'Keep that energy.'])[pick];
  elsif cardinality(wins) = 0 then
    verdict := 'Losses: ' || array_to_string(losses, ', ') || '. '
      || (array['The couch sends its thanks.', 'Bold strategy.', 'Your future self has notes.'])[pick];
  else
    verdict := 'Wins: ' || array_to_string(wins, ', ') || '. Losses: '
      || array_to_string(losses, ', ') || '. '
      || (array['The couch sends its thanks.', 'Bold strategy.', 'Your future self has notes.'])[pick];
  end if;

  return stats || E'\n' || verdict;
end;
$$;

-- Only the trigger below calls it, so no client role may run it.
revoke all on function public.checkin_summary(uuid, numeric, boolean, numeric)
  from public, anon, authenticated;

-- ---------------------------------------------------------------------------------------------
-- 2. The trigger writes the text when the check-in is saved
-- ---------------------------------------------------------------------------------------------

create or replace function public.create_checkin_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.posts (author_id, kind, checkin_id, body)
  values (
    new.user_id,
    'checkin',
    new.id,
    public.checkin_summary(new.id, new.sleep_hours, new.workout, new.steps_k)
  );
  return new;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- 3. Existing check-in posts, and the body rule
-- ---------------------------------------------------------------------------------------------

alter table public.posts drop constraint posts_kind_fields_check;

update public.posts p
   set body = public.checkin_summary(c.id, c.sleep_hours, c.workout, c.steps_k)
  from public.daily_checkins c
 where p.kind = 'checkin' and p.checkin_id = c.id;

alter table public.posts add constraint posts_kind_fields_check check (
  (kind = 'update'
    and update_category is not null and showing_off_category is null and checkin_id is null
    and (public.clean_text(body) <> '' or photo_path is not null))
  or (kind = 'showing_off'
    and showing_off_category is not null and photo_path is not null
    and update_category is null and checkin_id is null)
  or (kind = 'checkin'
    and checkin_id is not null and body <> '' and photo_path is null
    and update_category is null and showing_off_category is null)
);
