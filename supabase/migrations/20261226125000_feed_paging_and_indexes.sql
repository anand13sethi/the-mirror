-- The Mirror: paging by "older than the last post seen", and two notification indexes (D-60).
--
-- The feed no longer pages by offset. Each page asks for the posts older than the last one the
-- reader has, by (created_at, id), which is stable when posts arrive or go while someone is paging.
-- This index is that order, so a page is an index range scan. It also covers the plain
-- `created_at desc` order, so the older single-column index is dropped.

create index posts_feed_idx on public.posts (created_at desc, id desc);
drop index public.posts_created_at_idx;

-- The bell's unread count, and "mark everything read", look for one person's unread rows only.
create index notifications_recipient_unread_idx
  on public.notifications (recipient_id) where read_at is null;

-- Deleting a person sets `actor_id` to null on their notifications. Without an index on the column,
-- that scans the whole table.
create index notifications_actor_id_idx on public.notifications (actor_id);
