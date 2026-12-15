-- The Mirror: body metrics are private to each person.
--
-- weekly_report_body returned every member's weight, waist and body fat to any member or the Ghost.
-- Nothing in the app reads it any more (the weekly report shows day counts only), and body metrics
-- must never be public, so it now returns only the caller's own row. The Ghost has no body row of
-- their own and gets none. The signature is unchanged, so the grants stay as they were.

create or replace function public.weekly_report_body(p_week date)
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
  return query
    select * from public.weekly_body_for(p_week) b
    where b.user_id = (select auth.uid());
end;
$$;
