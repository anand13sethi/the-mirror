-- The Mirror: peer ratings of Showing Off posts (docs/features/ratings.md).
-- Each member rates a Showing Off post in three categories (Face & Skin, Hair, Presentation), each
-- a whole number from 1 to 5. Ratings are attributed: the group sees who rated and what they gave.
-- Clients never write the table: every change goes through `rate_post`, and every read goes through
-- `post_ratings_for` and `pending_ratings`. Same privilege pattern as the earlier migrations: no
-- client privileges until granted, and every function is revoked from public/anon/authenticated and
-- granted back only where needed.

-- ---------------------------------------------------------------------------------------------
-- Table
-- ---------------------------------------------------------------------------------------------

create table public.post_ratings (
  post_id uuid not null references public.posts (id) on delete cascade,
  rater_id uuid not null references public.profiles (id) on delete cascade,
  face_skin smallint not null check (face_skin between 1 and 5),
  hair smallint not null check (hair between 1 and 5),
  presentation smallint not null check (presentation between 1 and 5),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (post_id, rater_id)
);
create index post_ratings_rater_id_idx on public.post_ratings (rater_id);

-- ---------------------------------------------------------------------------------------------
-- The rules the database enforces on every insert and update, whoever makes it: only Showing Off
-- posts are rated, nobody rates their own post, and only a current member rates. Security definer
-- so it can read posts and memberships whatever the caller may see.
-- ---------------------------------------------------------------------------------------------

create function public.post_ratings_guard()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  target_kind public.post_kind;
  target_author uuid;
begin
  select p.kind, p.author_id into target_kind, target_author
    from public.posts p where p.id = new.post_id;
  if target_kind is distinct from 'showing_off' then
    raise exception 'only a Showing Off post can be rated' using errcode = 'check_violation';
  end if;
  if target_author = new.rater_id then
    raise exception 'you cannot rate your own post' using errcode = 'check_violation';
  end if;
  if not exists (select 1 from public.memberships m where m.user_id = new.rater_id) then
    raise exception 'only a member can rate a post' using errcode = 'insufficient_privilege';
  end if;
  return new;
end;
$$;

create trigger post_ratings_guard_trigger
  before insert or update on public.post_ratings
  for each row execute function public.post_ratings_guard();

-- ---------------------------------------------------------------------------------------------
-- Functions
-- ---------------------------------------------------------------------------------------------

-- Gives, or changes, the caller's own rating of a post. Returns nothing; the summary is read with
-- post_ratings_for.
create function public.rate_post(p_post uuid, p_face_skin int, p_hair int, p_presentation int)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can rate a post' using errcode = 'insufficient_privilege';
  end if;
  if p_face_skin is null or p_face_skin not between 1 and 5
    or p_hair is null or p_hair not between 1 and 5
    or p_presentation is null or p_presentation not between 1 and 5
  then
    raise exception 'each score must be a whole number from 1 to 5' using errcode = 'check_violation';
  end if;
  insert into public.post_ratings (post_id, rater_id, face_skin, hair, presentation)
    values (p_post, (select auth.uid()), p_face_skin, p_hair, p_presentation)
    on conflict (post_id, rater_id) do update
      set face_skin = excluded.face_skin,
          hair = excluded.hair,
          presentation = excluded.presentation,
          updated_at = now();
end;
$$;

-- One row per Showing Off post in the list. Only current members count: a former member's rating
-- is not shown and not counted. `member_count` is the current members, excluding admins.
-- `raters` lists every counted rating by display name. No email, and no rater id, is returned.
create function public.post_ratings_for(p_post_ids uuid[])
returns table (
  post_id uuid,
  rated_count integer,
  member_count integer,
  average_face_skin numeric,
  average_hair numeric,
  average_presentation numeric,
  overall numeric,
  my_face_skin smallint,
  my_hair smallint,
  my_presentation smallint,
  raters jsonb
)
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  total_members integer;
begin
  if not (public.is_member() or public.is_admin()) then
    raise exception 'only members and admins can see ratings' using errcode = 'insufficient_privilege';
  end if;
  select count(*)::integer into total_members
    from public.memberships m
    where not exists (select 1 from public.app_admins a where a.user_id = m.user_id);

  return query
    with wanted as (
      select p.id
      from public.posts p
      where p.kind = 'showing_off' and p.id = any (coalesce(p_post_ids, '{}'::uuid[]))
    ),
    counted as (
      select r.post_id as rated_post, r.rater_id, r.face_skin, r.hair, r.presentation
      from public.post_ratings r
      join public.memberships m on m.user_id = r.rater_id
      where r.post_id in (select w.id from wanted w)
    ),
    stats as (
      select
        w.id as stat_post,
        count(c.rater_id)::integer as stat_rated,
        avg(c.face_skin) as face,
        avg(c.hair) as hair,
        avg(c.presentation) as presentation
      from wanted w
      left join counted c on c.rated_post = w.id
      group by w.id
    )
    select
      s.stat_post,
      s.stat_rated,
      total_members,
      round(s.face, 1),
      round(s.hair, 1),
      round(s.presentation, 1),
      round((s.face + s.hair + s.presentation) / 3, 1),
      (select c.face_skin from counted c
        where c.rated_post = s.stat_post and c.rater_id = (select auth.uid())),
      (select c.hair from counted c
        where c.rated_post = s.stat_post and c.rater_id = (select auth.uid())),
      (select c.presentation from counted c
        where c.rated_post = s.stat_post and c.rater_id = (select auth.uid())),
      (select coalesce(jsonb_agg(
          jsonb_build_object(
            'display_name', pr.display_name,
            'face_skin', c.face_skin,
            'hair', c.hair,
            'presentation', c.presentation
          )
          order by pr.display_name, c.rater_id
        ), '[]'::jsonb)
        from counted c
        join public.profiles pr on pr.id = c.rater_id
        where c.rated_post = s.stat_post)
    from stats s;
end;
$$;

-- Up to p_limit Showing Off posts, newest first, that the caller has neither written nor rated.
-- Members only. The limit must be from 1 to 50.
create function public.pending_ratings(p_limit int default 5)
returns table (post_id uuid, author_name text, created_at timestamptz)
language plpgsql
stable
security definer
set search_path = ''
as $$
begin
  if not public.is_member() then
    raise exception 'only a member can see pending ratings' using errcode = 'insufficient_privilege';
  end if;
  if p_limit is null or p_limit not between 1 and 50 then
    raise exception 'the limit must be from 1 to 50' using errcode = 'check_violation';
  end if;
  return query
    select p.id, pr.display_name, p.created_at
    from public.posts p
    join public.profiles pr on pr.id = p.author_id
    where p.kind = 'showing_off'
      and p.author_id <> (select auth.uid())
      and not exists (
        select 1 from public.post_ratings r
        where r.post_id = p.id and r.rater_id = (select auth.uid())
      )
    order by p.created_at desc, p.id desc
    limit p_limit;
end;
$$;

-- ---------------------------------------------------------------------------------------------
-- Privileges and row level security
-- ---------------------------------------------------------------------------------------------

-- The table has no client privileges and no policy: clients cannot read or write it directly. The
-- functions above (security definer) are the only way in.
revoke all on public.post_ratings from public, anon, authenticated;
alter table public.post_ratings enable row level security;

revoke all on function
  public.post_ratings_guard(), public.rate_post(uuid, int, int, int),
  public.post_ratings_for(uuid[]), public.pending_ratings(int)
  from public, anon, authenticated;

grant execute on function
  public.rate_post(uuid, int, int, int), public.post_ratings_for(uuid[]), public.pending_ratings(int)
  to authenticated;
