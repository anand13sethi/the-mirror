-- The Mirror: today's check-in closes at 23:55 IST (docs/features/checkins.md, D-64).
-- Until now the database accepted today's check-in until midnight. From 23:55 to midnight (IST) it
-- now refuses it with a clear error, so the Sunday report, published at 23:55, never misses one.
-- The day itself is unchanged: 00:00 IST starts a new day with a new window.
-- Same privilege pattern as the other migrations: every function is revoked from public, anon and
-- authenticated. None of these is called by a client; the trigger runs them as the owner.

-- The instant a day's check-in window ends: 23:55 IST on that day.
create function public.checkin_closes_at(p_day date)
returns timestamptz
language sql
immutable
set search_path = ''
as $$
  select (p_day + time '23:55') at time zone 'Asia/Kolkata'
$$;

-- Whether a check-in for the IST day that contains p_at can still be saved at p_at. The instant is
-- a parameter so the edges (23:54 open, 23:55 closed, 00:00 a new day) can be tested.
create function public.checkin_is_open(p_at timestamptz default now())
returns boolean
language sql
stable
set search_path = ''
as $$
  select p_at < public.checkin_closes_at((p_at at time zone 'Asia/Kolkata')::date)
$$;

-- Refuses today's check-in once the window has closed, with an error the app can name (SQLSTATE
-- MR001). A trigger rather than a policy so the refusal is not the generic row level security one.
-- It is a boundary for every request that runs as a role (authenticated, anon, service_role). A
-- session with no role set, which is the owner in the SQL editor, is not held to it, so the owner
-- can still repair data by hand. A day other than today is left to the insert policy.
create function public.enforce_checkin_cutoff()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if current_setting('role') <> 'none'
    and new.day = public.ist_today()
    and not public.checkin_is_open()
  then
    raise exception 'today''s check-in closed at 11:55 PM IST' using errcode = 'MR001';
  end if;
  return new;
end;
$$;

create trigger daily_checkins_cutoff
  before insert on public.daily_checkins
  for each row execute function public.enforce_checkin_cutoff();

revoke all on function
  public.checkin_closes_at(date), public.checkin_is_open(timestamptz),
  public.enforce_checkin_cutoff()
  from public, anon, authenticated;
