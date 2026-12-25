-- The Mirror: body metrics are readable only by their owner.
--
-- The read policy on body_checkins let every member and the Ghost select every row, so any signed-in
-- member could read the others' weight, waist and body fat straight from the API. Body metrics are
-- private: the table now returns a person's own rows and nobody else's. The Ghost has no body row of
-- their own and therefore reads none.
--
-- Nothing else relied on the wide read. The app reads only the caller's own rows (it filters by
-- user id), and every SQL reader of the table is security definer (the reminders, the purge,
-- weekly_body_for through weekly_report_body, which has returned only the caller's row since
-- 20261216140000_weekly_body_own_only.sql), so none of them is affected by row level security.

drop policy body_checkins_select on public.body_checkins;

create policy body_checkins_select on public.body_checkins for select to authenticated
  using (user_id = (select auth.uid()));
