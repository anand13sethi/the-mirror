-- New posts notify the group.
--
-- 1. A new notification kind, 'post': when someone posts to the group, every other current member
--    who has activity notifications on is told. The author is not told about their own post.
--    The Activity switch already promises "Group posts and milestones"; this is what it was for.
--
-- Phone push needs nothing new: the notifications_push trigger fires on every insert into
-- notifications, so a 'post' row is sent to subscribed phones the same way as the others.

-- ---------------------------------------------------------------------------------------------
-- 1. The 'post' notification kind
-- ---------------------------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (
    kind in (
      'reaction', 'comment', 'proposal', 'decision', 'weekly_report',
      'checkin_reminder', 'weigh_in_reminder', 'rating', 'post'
    )
  );

-- Only current members are in memberships, so a removed member or the Ghost is never told.
-- wants_notification() checks the same and the preference switch, so a missing row means on.
create function public.notify_on_post()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.notifications (recipient_id, kind, subject_id, actor_id)
  select m.user_id, 'post', new.id, new.author_id
    from public.memberships m
    where m.user_id <> new.author_id
      and public.wants_notification(m.user_id, 'activity');
  return new;
end;
$$;

create trigger posts_notify
  after insert on public.posts
  for each row execute function public.notify_on_post();

-- A trigger function is never called by a client, so no role may execute it.
revoke all on function public.notify_on_post() from public, anon, authenticated;
