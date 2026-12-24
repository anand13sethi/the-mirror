-- Limits on spam and storage (docs/features/notifications.md, "Limits").
--
-- 1. At most 20 posts plus comments per person in any 10 minutes. A burst of notifications to the
--    whole group (every post notifies every member) is the cost of a script or a stuck button.
-- 2. At most 10 photo posts per person per IST day. Photos are the only large thing a member can
--    store, and the group is four friends.
--
-- Both are separate before-insert triggers: they add a rule and do not change who may post (the post
-- and comment policies are untouched). Each refuses the row with its own error code, so the app can
-- show a friendly message instead of the server text (src/lib/errors.ts):
--   RL429  too many posts and comments in 10 minutes
--   RL430  too many photo posts today
-- Check-in posts are written by the check-in trigger, at most one a day, so they are never counted
-- and never refused.

create function public.limit_post_and_comment_rate()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  used integer;
begin
  if tg_table_name = 'posts' then
    if new.kind = 'checkin' then
      return new;
    end if;
  end if;
  select
    (select count(*) from public.posts p
      where p.author_id = new.author_id and p.kind <> 'checkin'
        and p.created_at > now() - interval '10 minutes')
    + (select count(*) from public.comments c
      where c.author_id = new.author_id
        and c.created_at > now() - interval '10 minutes')
    into used;
  if used >= 20 then
    raise exception 'rate limit: too many posts and comments, try again in a few minutes'
      using errcode = 'RL429';
  end if;
  return new;
end;
$$;

create trigger posts_rate_limit
  before insert on public.posts
  for each row execute function public.limit_post_and_comment_rate();

create trigger comments_rate_limit
  before insert on public.comments
  for each row execute function public.limit_post_and_comment_rate();

create function public.limit_photo_posts()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.photo_path is not null and (
    select count(*) from public.posts p
      where p.author_id = new.author_id
        and p.photo_path is not null
        and (p.created_at at time zone 'Asia/Kolkata')::date = public.ist_today()
  ) >= 10 then
    raise exception 'rate limit: too many photo posts today, try again tomorrow'
      using errcode = 'RL430';
  end if;
  return new;
end;
$$;

create trigger posts_photo_limit
  before insert on public.posts
  for each row execute function public.limit_photo_posts();

revoke all on function public.limit_post_and_comment_rate(), public.limit_photo_posts()
  from public, anon, authenticated;
