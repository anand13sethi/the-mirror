-- Replies and mentions notify the people in the conversation (docs/features/notifications.md).
--
-- 1. Five new notification kinds: 'thread_reply' and 'mention' (this migration writes them), and
--    'streak_risk', 'comeback' and 'poke' (written by 20261226113000_nudges_and_pokes.sql). The check is
--    rebuilt once, with every kind, so no later migration has to repeat the list.
-- 2. comments.mention_ids: the members a comment @mentions, validated by a trigger. The comment box
--    that fills it in is built with the feed; this is the column, the rules and what they notify.
-- 3. A comment notifies, once per person: a mentioned member ('mention'), else the post's author
--    ('comment'), else anyone who already commented on the post ('thread_reply'). The commenter is
--    never told about their own comment.
-- 4. A repeat does not stack. While a person still has an unread comment, thread_reply or mention
--    from the same commenter on the same post, the next one refreshes that row instead of adding
--    another. A refresh is an update, so it sends no second push.
--
-- create or replace keeps the privileges of notify_on_comment() and the comments_notify trigger.

-- ---------------------------------------------------------------------------------------------
-- 1. The notification kinds
-- ---------------------------------------------------------------------------------------------

alter table public.notifications drop constraint notifications_kind_check;
alter table public.notifications
  add constraint notifications_kind_check check (
    kind in (
      'reaction', 'comment', 'proposal', 'decision', 'weekly_report',
      'checkin_reminder', 'weigh_in_reminder', 'rating', 'post',
      'thread_reply', 'mention', 'streak_risk', 'comeback', 'poke'
    )
  );

-- ---------------------------------------------------------------------------------------------
-- 2. Mentions on a comment
-- ---------------------------------------------------------------------------------------------

alter table public.comments
  add column mention_ids uuid[] not null default '{}';

-- Checks the mentions before the comment is saved. Repeats are dropped quietly; anything else that is
-- wrong refuses the comment, because the picker in the app only offers valid people.
create function public.validate_comment_mentions()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  select coalesce(array_agg(distinct m), '{}') into new.mention_ids
    from unnest(new.mention_ids) as m;
  if cardinality(new.mention_ids) > 5 then
    raise exception 'a comment can mention at most 5 people' using errcode = 'check_violation';
  end if;
  if new.author_id = any (new.mention_ids) then
    raise exception 'you cannot mention yourself' using errcode = 'check_violation';
  end if;
  if exists (
    select 1 from unnest(new.mention_ids) as m
    where not exists (select 1 from public.memberships ms where ms.user_id = m)
  ) then
    raise exception 'only members can be mentioned' using errcode = 'check_violation';
  end if;
  return new;
end;
$$;

create trigger comments_validate_mentions
  before insert on public.comments
  for each row execute function public.validate_comment_mentions();

-- The app writes the mentions with the comment, like the post, the author and the body.
grant insert (mention_ids) on public.comments to authenticated;

-- ---------------------------------------------------------------------------------------------
-- 3 and 4. Who a comment notifies, and merging repeats
-- ---------------------------------------------------------------------------------------------

-- Writes one comment-family notification, or refreshes the unread one it would repeat (same
-- recipient, kind, post and commenter) by moving it to the top of the list.
create function public.notify_comment_event(p_recipient uuid, p_kind text, p_post uuid, p_actor uuid)
returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.notifications n
    set created_at = now()
    where n.recipient_id = p_recipient
      and n.kind = p_kind
      and n.subject_id = p_post
      and n.actor_id = p_actor
      and n.read_at is null;
  if not found then
    insert into public.notifications (recipient_id, kind, subject_id, actor_id)
      values (p_recipient, p_kind, p_post, p_actor);
  end if;
end;
$$;

-- One notification per recipient per comment, by priority: mention, then comment (the post's author),
-- then thread_reply (earlier commenters). Each recipient must want Activity notifications and be a
-- current member (wants_notification checks both).
create or replace function public.notify_on_comment()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  post_author uuid;
  target record;
begin
  select p.author_id into post_author from public.posts p where p.id = new.post_id;

  for target in
    select distinct on (c.recipient) c.recipient, c.kind
    from (
      select m as recipient, 'mention' as kind, 1 as priority
        from unnest(new.mention_ids) as m
      union all
      select post_author, 'comment', 2
        where post_author is not null
      union all
      select distinct o.author_id, 'thread_reply', 3
        from public.comments o
        where o.post_id = new.post_id and o.id <> new.id
    ) c
    where c.recipient <> new.author_id
      and public.wants_notification(c.recipient, 'activity')
    order by c.recipient, c.priority
  loop
    perform public.notify_comment_event(target.recipient, target.kind, new.post_id, new.author_id);
  end loop;
  return new;
end;
$$;

-- Trigger and helper functions are never called by a client, so no role may execute them.
revoke all on function
  public.validate_comment_mentions(),
  public.notify_comment_event(uuid, text, uuid, uuid)
  from public, anon, authenticated;
