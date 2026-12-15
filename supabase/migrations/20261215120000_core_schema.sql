-- The Mirror: core schema for one friend group.
-- Tables: profiles, app_admins, memberships, posts, daily_checkins, body_checkins, reactions,
-- comments, plus the private `post-photos` storage bucket and the keep-alive function.
-- Everything is deny-by-default: RLS is on for every table, and each client privilege is granted
-- explicitly. Later migrations must do the same (see docs/database.md).

-- ---------------------------------------------------------------------------------------------
-- Types
-- ---------------------------------------------------------------------------------------------

create type public.post_kind as enum ('update', 'showing_off', 'checkin');

create type public.update_category as enum (
  'general', 'workout', 'walking', 'meal', 'personal_best'
);

create type public.showing_off_category as enum (
  'face_skin', 'hair', 'lifestyle_presentation', 'outfit', 'grooming'
);

-- ---------------------------------------------------------------------------------------------
-- Time helpers (the whole app runs on Indian Standard Time)
-- ---------------------------------------------------------------------------------------------

create function public.ist_today()
returns date
language sql
stable
set search_path = ''
as $$
  select (now() at time zone 'Asia/Kolkata')::date
$$;

-- The Monday of the week that contains d (date_trunc('week') is ISO: weeks start on Monday).
create function public.week_start(d date)
returns date
language sql
immutable
set search_path = ''
as $$
  select date_trunc('week', d::timestamp)::date
$$;

-- ---------------------------------------------------------------------------------------------
-- Text helper
-- ---------------------------------------------------------------------------------------------

-- Trims whitespace from both ends. Unlike btrim, which removes only spaces, this also removes tabs,
-- line breaks, no-break and other Unicode spaces, and invisible zero-width and direction marks, so a
-- value made only of those counts as blank. The characters are listed explicitly because the regex
-- class \s depends on the database locale.
create function public.clean_text(t text)
returns text
language sql
immutable
set search_path = ''
as $$
  select regexp_replace(t, '^[\s\u00a0\u00ad\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u206f\u3000\ufeff]+|[\s\u00a0\u00ad\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u2066-\u206f\u3000\ufeff]+$', '', 'g')
$$;

-- ---------------------------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------------------------

create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  display_name text not null
    constraint profiles_display_name_check
    check (char_length(display_name) between 1 and 40 and display_name = public.clean_text(display_name)),
  created_at timestamptz not null default now()
);

-- The Ghost role. Rows are added only by the owner, with SQL (docs/database.md).
create table public.app_admins (
  user_id uuid primary key references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

-- One row = a member of the single group.
create table public.memberships (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  joined_at timestamptz not null default now(),
  admitted_by uuid references public.profiles (id) on delete set null
);
create index memberships_admitted_by_idx on public.memberships (admitted_by);

create table public.daily_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  day date not null default public.ist_today(),
  sleep_hours numeric(4, 2) check (sleep_hours between 0 and 24),
  workout boolean,
  steps_k numeric(5, 2) check (steps_k between 0 and 100),
  created_at timestamptz not null default now(),
  unique (user_id, day)
);

create table public.posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles (id) on delete cascade,
  kind public.post_kind not null,
  update_category public.update_category,
  showing_off_category public.showing_off_category,
  body text not null default '' check (char_length(body) <= 1000),
  photo_path text,
  checkin_id uuid references public.daily_checkins (id) on delete cascade,
  created_at timestamptz not null default now(),
  -- The category fields must match the kind. A check-in post is made only by the trigger below.
  constraint posts_kind_fields_check check (
    (kind = 'update'
      and update_category is not null and showing_off_category is null and checkin_id is null
      and (public.clean_text(body) <> '' or photo_path is not null))
    or (kind = 'showing_off'
      and showing_off_category is not null and photo_path is not null
      and update_category is null and checkin_id is null)
    or (kind = 'checkin'
      and checkin_id is not null and body = '' and photo_path is null
      and update_category is null and showing_off_category is null)
  ),
  -- Photos live in the bucket under the author's own folder.
  constraint posts_photo_path_check check (
    photo_path is null or starts_with(photo_path, author_id::text || '/')
  )
);
create index posts_created_at_idx on public.posts (created_at desc);
create index posts_author_id_idx on public.posts (author_id);
create unique index posts_checkin_id_key on public.posts (checkin_id) where checkin_id is not null;

create table public.body_checkins (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  week_start date not null default public.week_start(public.ist_today())
    constraint body_checkins_week_start_check check (week_start = public.week_start(week_start)),
  is_join boolean not null default false,
  weight_kg numeric(5, 2) check (weight_kg between 20 and 400),
  waist_cm numeric(5, 1) check (waist_cm between 20 and 300),
  body_fat_pct numeric(4, 1) check (body_fat_pct between 1 and 80),
  created_at timestamptz not null default now()
);
-- One join (baseline) entry per person; at most one weekly entry per person per week.
create unique index body_checkins_one_join_key on public.body_checkins (user_id) where is_join;
create unique index body_checkins_one_per_week_key
  on public.body_checkins (user_id, week_start) where not is_join;
create index body_checkins_user_week_idx on public.body_checkins (user_id, week_start desc);

create table public.reactions (
  post_id uuid not null references public.posts (id) on delete cascade,
  user_id uuid not null references public.profiles (id) on delete cascade,
  emoji text not null check (emoji in ('🔥', '💪', '👏', '😂', '💀', '🙌')),
  created_at timestamptz not null default now(),
  primary key (post_id, user_id, emoji)
);
create index reactions_user_id_idx on public.reactions (user_id);

create table public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.posts (id) on delete cascade,
  author_id uuid not null references public.profiles (id) on delete cascade,
  body text not null check (char_length(body) between 1 and 500 and public.clean_text(body) <> ''),
  created_at timestamptz not null default now()
);
create index comments_post_id_created_at_idx on public.comments (post_id, created_at);
create index comments_author_id_idx on public.comments (author_id);

-- ---------------------------------------------------------------------------------------------
-- Role helpers. Security definer so policies can use them without recursing into the tables
-- they read; search_path is empty so nothing can be shadowed.
-- ---------------------------------------------------------------------------------------------

create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.app_admins where user_id = (select auth.uid()))
$$;

create function public.is_member()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (select 1 from public.memberships where user_id = (select auth.uid()))
$$;

-- ---------------------------------------------------------------------------------------------
-- Triggers and RPCs
-- ---------------------------------------------------------------------------------------------

-- Creates the profile for every new auth user. The display name mirrors `toAuthUser` in
-- src/features/auth/services/supabase-auth-service.ts only in using the trimmed `display_name`
-- metadata when it is a non-blank string. Otherwise it is the literal "Member": unlike the app's
-- in-memory fallback (shown only to the user), the profile is visible to every member, so the email
-- is never used. The name is cut to 40 characters so a long value can never make sign-up fail.
create function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  chosen text;
begin
  chosen := public.clean_text(
    case
      when jsonb_typeof(new.raw_user_meta_data -> 'display_name') = 'string'
        then new.raw_user_meta_data ->> 'display_name'
    end
  );
  chosen := public.clean_text(left(coalesce(chosen, ''), 40));
  if chosen = '' then
    chosen := 'Member';
  end if;
  insert into public.profiles (id, display_name) values (new.id, chosen);
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Backfill: the trigger above only sees accounts created after it exists. Accounts that were already
-- in auth.users when this migration is applied get their profile here, with the same name rule as
-- handle_new_user() (trimmed display_name metadata, cut to 40, else the literal "Member", never the
-- email). It does not depend on the trigger, skips accounts that already have a profile, and is safe
-- to run again. supabase/tests/backfill.test.mjs extracts this statement by its two marker lines.
-- backfill-profiles:begin
insert into public.profiles (id, display_name)
select
  u.id,
  coalesce(
    nullif(
      public.clean_text(left(coalesce(
        public.clean_text(
          case
            when jsonb_typeof(u.raw_user_meta_data -> 'display_name') = 'string'
              then u.raw_user_meta_data ->> 'display_name'
          end
        ),
        ''
      ), 40)),
      ''
    ),
    'Member'
  )
from auth.users u
where not exists (select 1 from public.profiles p where p.id = u.id)
on conflict (id) do nothing;
-- backfill-profiles:end

-- The Ghost only administers: an account cannot be both an admin and a member.
create function public.prevent_admin_member()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if tg_table_name = 'memberships' then
    if exists (select 1 from public.app_admins where user_id = new.user_id) then
      raise exception 'an admin cannot be a member' using errcode = 'check_violation';
    end if;
  elsif exists (select 1 from public.memberships where user_id = new.user_id) then
    raise exception 'a member cannot be an admin' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger memberships_not_admin
  before insert or update of user_id on public.memberships
  for each row execute function public.prevent_admin_member();

create trigger app_admins_not_member
  before insert or update of user_id on public.app_admins
  for each row execute function public.prevent_admin_member();

-- Every saved daily check-in is posted to the feed as an update of kind 'checkin'.
create function public.create_checkin_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.posts (author_id, kind, checkin_id) values (new.user_id, 'checkin', new.id);
  return new;
end;
$$;

create trigger daily_checkins_create_post
  after insert on public.daily_checkins
  for each row execute function public.create_checkin_post();

-- The bootstrap path for membership (proposals and votes arrive later). Admin only.
create function public.admin_admit_member(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can admit members' using errcode = 'insufficient_privilege';
  end if;
  insert into public.memberships (user_id, admitted_by)
    values (target, (select auth.uid()))
    on conflict (user_id) do nothing;
end;
$$;

create function public.admin_remove_member(target uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_admin() then
    raise exception 'only an admin can remove members' using errcode = 'insufficient_privilege';
  end if;
  delete from public.memberships where user_id = target;
end;
$$;

-- For the daily keep-alive workflow. Callable without signing in; returns nothing but the time.
create function public.keep_alive()
returns timestamptz
language sql
stable
set search_path = ''
as $$
  select now()
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges. Start from nothing: no client privileges until granted.
--
-- Tables: Supabase grants new tables in `public` to the API roles, so the default privileges are
-- revoked below (this covers tables and functions created later by the role that runs this file).
-- Functions: Postgres also grants EXECUTE on every new function to PUBLIC, and that is separate
-- from default privileges, so it stays in force whatever the schema defaults say. Every new
-- function must therefore be followed by
--   revoke execute on function <name>(<args>) from public, anon, authenticated;
-- and then an explicit grant to only the roles that need it. The test "no function is executable
-- by anon except keep_alive" fails if one is missed.
-- ---------------------------------------------------------------------------------------------

alter default privileges in schema public revoke all on tables from anon, authenticated;
alter default privileges in schema public revoke all on functions from anon, authenticated;

revoke all on function
  public.ist_today(), public.week_start(date), public.clean_text(text), public.is_admin(),
  public.is_member(), public.handle_new_user(), public.prevent_admin_member(), public.create_checkin_post(),
  public.admin_admit_member(uuid), public.admin_remove_member(uuid), public.keep_alive()
  from public, anon, authenticated;

grant execute on function
  public.ist_today(), public.week_start(date), public.clean_text(text), public.is_admin(),
  public.is_member(), public.admin_admit_member(uuid), public.admin_remove_member(uuid)
  to authenticated;
grant execute on function public.keep_alive() to anon, authenticated;

revoke all on public.profiles, public.app_admins, public.memberships, public.daily_checkins,
  public.posts, public.body_checkins, public.reactions, public.comments
  from anon, authenticated;

-- app_admins gets no client privileges at all; clients ask `is_admin()` instead.
grant select on public.profiles to authenticated;
grant update (display_name) on public.profiles to authenticated;
grant select on public.memberships to authenticated;
grant select on public.daily_checkins to authenticated;
grant insert (user_id, day, sleep_hours, workout, steps_k) on public.daily_checkins to authenticated;
grant select, delete on public.posts to authenticated;
grant insert (author_id, kind, update_category, showing_off_category, body, photo_path)
  on public.posts to authenticated;
grant select on public.body_checkins to authenticated;
grant insert (user_id, week_start, is_join, weight_kg, waist_cm, body_fat_pct)
  on public.body_checkins to authenticated;
grant select, insert, delete on public.reactions to authenticated;
grant select, delete on public.comments to authenticated;
grant insert (post_id, author_id, body) on public.comments to authenticated;

-- ---------------------------------------------------------------------------------------------
-- Row level security
-- ---------------------------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.app_admins enable row level security;
alter table public.memberships enable row level security;
alter table public.daily_checkins enable row level security;
alter table public.posts enable row level security;
alter table public.body_checkins enable row level security;
alter table public.reactions enable row level security;
alter table public.comments enable row level security;

-- Reading: members and admins see the group; anyone signed in sees only their own profile.
create policy profiles_select on public.profiles for select to authenticated
  using (
    id = (select auth.uid())
    or (select public.is_admin())
    or ((select public.is_member())
        and exists (select 1 from public.memberships m where m.user_id = profiles.id))
  );

create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()))
  with check (id = (select auth.uid()));

create policy memberships_select on public.memberships for select to authenticated
  using (
    user_id = (select auth.uid()) or (select public.is_member()) or (select public.is_admin())
  );

create policy daily_checkins_select on public.daily_checkins for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

create policy daily_checkins_insert_own_today on public.daily_checkins for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and day = public.ist_today()
    and (select public.is_member())
  );

create policy posts_select on public.posts for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

create policy posts_insert_own on public.posts for insert to authenticated
  with check (
    author_id = (select auth.uid())
    and kind in ('update', 'showing_off')
    and (select public.is_member())
  );

-- A check-in post is the record of a check-in, which cannot be undone; only the admin can remove it.
create policy posts_delete_own on public.posts for delete to authenticated
  using (author_id = (select auth.uid()) and kind <> 'checkin' and (select public.is_member()));

create policy posts_delete_admin on public.posts for delete to authenticated
  using ((select public.is_admin()));

create policy body_checkins_select on public.body_checkins for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

create policy body_checkins_insert_own_this_week on public.body_checkins for insert to authenticated
  with check (
    user_id = (select auth.uid())
    and week_start = public.week_start(public.ist_today())
    and (select public.is_member())
  );

create policy reactions_select on public.reactions for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

create policy reactions_insert_own on public.reactions for insert to authenticated
  with check (user_id = (select auth.uid()) and (select public.is_member()));

create policy reactions_delete_own on public.reactions for delete to authenticated
  using (user_id = (select auth.uid()) and (select public.is_member()));

create policy comments_select on public.comments for select to authenticated
  using ((select public.is_member()) or (select public.is_admin()));

create policy comments_insert_own on public.comments for insert to authenticated
  with check (author_id = (select auth.uid()) and (select public.is_member()));

create policy comments_delete_own on public.comments for delete to authenticated
  using (author_id = (select auth.uid()) and (select public.is_member()));

create policy comments_delete_admin on public.comments for delete to authenticated
  using ((select public.is_admin()));

-- ---------------------------------------------------------------------------------------------
-- Storage: a private bucket for post photos. Objects are named `<user id>/<file>`.
-- ---------------------------------------------------------------------------------------------

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('post-photos', 'post-photos', false, 5242880, array['image/jpeg', 'image/png', 'image/webp']);

create policy post_photos_select on storage.objects for select to authenticated
  using (
    bucket_id = 'post-photos' and ((select public.is_member()) or (select public.is_admin()))
  );

create policy post_photos_insert_own on storage.objects for insert to authenticated
  with check (
    bucket_id = 'post-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_member())
  );

create policy post_photos_delete_own on storage.objects for delete to authenticated
  using (
    bucket_id = 'post-photos'
    and (storage.foldername(name))[1] = (select auth.uid())::text
    and (select public.is_member())
  );

create policy post_photos_delete_admin on storage.objects for delete to authenticated
  using (bucket_id = 'post-photos' and (select public.is_admin()));
