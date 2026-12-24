-- The Mirror: two new post kinds, 'poll' and 'recap' (docs/features/feed.md).
--
-- A new enum value cannot be used in the transaction that adds it, so this file only adds the two
-- values. The rules that mention them are in 20261226121000_post_kind_rules.sql.
--   poll:  a question from a member, with two to four options (20261226123000_polls.sql).
--   recap: the weekly recap, written by the database when a weekly report is published
--          (20261226124000_weekly_recap.sql). It has no author.

alter type public.post_kind add value if not exists 'poll';
alter type public.post_kind add value if not exists 'recap';
