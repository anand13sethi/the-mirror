-- The Mirror: what each post kind must look like, now that there are five (docs/database.md).
--
-- 1. `author_id` may be empty, for a recap only. A recap belongs to the group, not to a member, so
--    nobody is credited and nobody is notified of their own post.
-- 2. `recap_week` and `recap_awards` say which week a recap is for and who won what. `edited_at`
--    marks a post whose text was changed inside the 10-minute window (20261226122000_post_edit_window.sql).
-- 3. posts_kind_fields_check is redefined for all five kinds. The check-in rule from
--    20261216160000_checkin_post_summary.sql is kept: a check-in post needs a non-empty body.
-- Clients still insert only 'update' and 'showing_off' posts directly (posts_insert_own is unchanged).
-- Polls come from create_poll() and recaps from a trigger, so neither can be forged.

alter table public.posts alter column author_id drop not null;

alter table public.posts
  add column edited_at timestamptz,
  add column recap_week date,
  add column recap_awards jsonb;

-- One recap per published week. A plain date, not a foreign key: reports are old data the nightly
-- purge removes, and so does it the recap post (by its own date).
create unique index posts_recap_week_key on public.posts (recap_week) where recap_week is not null;

alter table public.posts drop constraint posts_kind_fields_check;

alter table public.posts add constraint posts_kind_fields_check check (
  (kind = 'update'
    and author_id is not null
    and update_category is not null and showing_off_category is null and checkin_id is null
    and recap_week is null and recap_awards is null
    and (public.clean_text(body) <> '' or photo_path is not null))
  or (kind = 'showing_off'
    and author_id is not null
    and showing_off_category is not null and photo_path is not null
    and update_category is null and checkin_id is null
    and recap_week is null and recap_awards is null)
  or (kind = 'checkin'
    and author_id is not null
    and checkin_id is not null and body <> '' and photo_path is null
    and update_category is null and showing_off_category is null
    and recap_week is null and recap_awards is null)
  or (kind = 'poll'
    and author_id is not null
    and public.clean_text(body) <> '' and photo_path is null
    and update_category is null and showing_off_category is null and checkin_id is null
    and recap_week is null and recap_awards is null)
  or (kind = 'recap'
    and author_id is null
    and recap_week is not null and recap_awards is not null
    and jsonb_typeof(recap_awards) = 'array'
    and body = '' and photo_path is null
    and update_category is null and showing_off_category is null and checkin_id is null)
);
