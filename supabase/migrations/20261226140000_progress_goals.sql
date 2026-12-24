-- Personal goals: one goal per member, for example "5 workouts a week through January".
-- A habit goal (workout days, step days or sleep nights per week) is visible to the other members
-- and the Ghost. A body goal (a weight target) is visible only to its owner, and to nobody else,
-- the Ghost included. Progress is worked out in the app from the owner's own check-ins; the table
-- only holds the goal.

create table public.member_goals (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  kind text not null check (kind in ('workout_days', 'step_days', 'sleep_nights', 'weight_kg')),
  -- A habit goal is a number of days a week (1 to 7); a weight goal is a number of kilograms.
  target numeric(6, 2) not null,
  starts_on date not null default public.ist_today(),
  ends_on date not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint member_goals_target_check check (
    (kind = 'weight_kg' and target between 20 and 400)
    or (kind <> 'weight_kg' and target = trunc(target) and target between 1 and 7)
  ),
  constraint member_goals_period_check check (ends_on >= starts_on and ends_on <= starts_on + 366)
);

-- Changing a goal starts it again today, so its progress is never counted from the old start.
create function public.member_goals_restart()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.starts_on := public.ist_today();
  new.updated_at := now();
  return new;
end;
$$;

create trigger member_goals_restart_trigger
  before update on public.member_goals
  for each row execute function public.member_goals_restart();

revoke all on function public.member_goals_restart() from public, anon, authenticated;

revoke all on public.member_goals from public, anon, authenticated;
grant select, delete on public.member_goals to authenticated;
grant insert (user_id, kind, target, ends_on) on public.member_goals to authenticated;
grant update (kind, target, ends_on) on public.member_goals to authenticated;

alter table public.member_goals enable row level security;

-- Your own goal, whatever it is; everybody else's only when it is a habit goal.
create policy member_goals_select on public.member_goals for select to authenticated
  using (
    user_id = (select auth.uid())
    or (kind <> 'weight_kg' and ((select public.is_member()) or (select public.is_admin())))
  );

create policy member_goals_insert_own on public.member_goals for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and ends_on >= public.ist_today()
    and (select public.is_member())
  );

create policy member_goals_update_own on public.member_goals for update to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()))
  with check (
    user_id = (select auth.uid())
    and ends_on >= public.ist_today()
    and (select public.is_member())
  );

create policy member_goals_delete_own on public.member_goals for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()));
