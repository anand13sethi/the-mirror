# Weekly report

The group's weekly report: one card per member for the week (Monday to Sunday, IST), a leaderboard, and the body changes. It is published as a snapshot every Sunday at 11:55 PM IST, the moment that day's check-ins close, and the latest one shows on Home in the top row, beside the week so far.

Status: the database part (migration `20261215170000_weekly_report.sql`, its tests) and the Home cards are built. The report itself is not a feed post; a short recap card with awards is, see [The recap card](#the-recap-card).

## What the owner decided

- One group. Days are IST; weeks run Monday to Sunday.
- Daily data comes from `daily_checkins` (sleep hours, workout yes or no, steps in thousands). An update post in the `workout` category also counts as a workout yes for its IST day, once.
- Targets: sleep 7 hours or more (a blank is a miss); workout yes on 3 or more days; steps 8 thousand or more on 3 or more days (a blank is a miss).
- Score: the average of three parts, each capped at 100%: `min(sleep_days / 7, 1)`, `min(workout_days / 3, 1)` and `min(steps_days / 3, 1)`, shown as a whole percentage.
- Streak: consecutive weeks in which the workout and steps targets were both hit. Sleep does not count. It counts back from the most recently published week.
- Leaderboard: ranked by targets hit this week (0 to 3), then streak.
- Body metrics (weight, waist, body fat) are shown, never scored. Blanks show "not logged". Weekly change is against last Monday's entry; overall change is against the join baseline.
- Members see each other's rows (names and numbers). No emails, ever.

## What the database enforces

Migration: `supabase/migrations/20261215170000_weekly_report.sql`. Tests: `supabase/tests/weekly-report.test.mjs` (PGlite).

- `weekly_reports` (one row per week, `week_start` a Monday, `payload` a JSON array with one element per member, `published_at`). Row level security is on. Members and the Ghost can read it; clients have no insert, update or delete, and no policy for them.
- `weekly_report_body(p_week)`: the caller's **own** body readings for the week, read live from `body_checkins`, with the weekly and overall changes. Members and the Ghost may call it, but it returns only the caller's row (migration `20261216140000_weekly_body_own_only.sql`; before that it returned every member's, which broke the rule that body metrics are private). The Ghost has no body row and gets none. A missing reading is null, never a miss. The app does not call it today: the report shows day counts only. It is the only read function a client can call.
- `publish_weekly_report(p_week)`: stores the snapshot, including each member's streak. It is idempotent (a second call stores nothing and returns false). It refuses a week that is not over yet (before 23:55 IST on its Sunday, when check-ins close; migration `20261226131000_report_and_reminder_times.sql`) and a date that is not a Monday. No client can call it.
- The streak is fixed at publish time and chains from the stored snapshots. For each member: a week that misses the streak condition (workout days under 3, or steps days under 3) stores 0; a week that qualifies stores the streak in the latest earlier snapshot that contains the member, plus 1; a member with no earlier snapshot uses `streak_for`, once. Unsaved fields at publish time count as misses. Later edits and deletes never change a stored snapshot.
- `streak_for(p_user, p_week)`: the streak ending at `p_week`, looking back at most 104 weeks, counted from live data. Internal. It is used only as the fallback above, and as a helper.
- The four internal functions (`weekly_metrics_for`, `weekly_body_for`, `current_report_week`, `streak_for`) are `security invoker` (the Postgres default, so they have no `security definer` clause). They do their own reads and check no access, so they must not run with elevated rights. Access is decided by the two `security definer` entry points, which check membership or the schedule first, and by execute grants: no client role can call the internal functions.
- pg_cron: when the extension is installed, the job `publish-weekly-report` runs at `25 18 * * 0` (18:25 UTC on Sunday, which is 23:55 IST; it was `30 17 * * 0`, 23:00 IST, until [D-64](../decisions.md#d-64-check-ins-close-at-1155-pm-the-reminder-moves-to-11-pm-and-the-report-waits-for-them), which rescheduled the same job by name). `current_report_week()` is unchanged: at 23:55 IST on Sunday it still returns that Sunday's week, and no check-in can be saved after 23:55, so the snapshot holds every check-in of the week. Its command is `select public.publish_weekly_report(public.current_report_week())`, so it takes no argument and holds no secrets. Where pg_cron is absent (the tests), the block is skipped.
- Privileges: every new function is revoked from `public`, `anon`, `authenticated` and `service_role`. `weekly_report_body` and `weekly_live_standings` are granted, to `authenticated`.
- `weekly_live_standings()`: every member's sleep, workout and steps day counts, targets hit and score for the IST week so far, from `weekly_metrics_for` (the report's own counting, not a copy of it). Members and the Ghost may call it (the same read rule as `weekly_reports`); anyone else is refused. It returns names and day counts only: no body data, no streak, no email.

## What the app does

Feature: `src/features/weekly-report/`.

- `LeaderboardCard` (Home, beside the week's progress on one surface), titled "Last week's standings · next on Sunday": avatar, name, targets hit (for example 3/3) and, when there is one, the streak, for the latest published week. A switch beside it shows **This week so far** instead, counted live: the same ranking by targets hit, then score, with each person's sleep, workout and steps days against their targets ("Sleep 4/7 · Workout 3/3 · Steps 1/3") and a line that it is not final until Sunday at 11:55 PM. Before the first report is published, only the week so far shows. It says "Ranked by consistency, not body metrics." Ties on targets are broken by streak (last week) or score (this week); people level on both share a rank. Each row is also one sentence for a screen reader (rank, name, "3 of 3 targets hit"). The live standings are read again after a check-in is saved.
- `WeeklyReportSheet` (opened by "The week in full" under the leaderboard): for each member, the streak, the score and the three day counts against their targets, in a sheet so Home stays calm. A blank counts as a miss, and the sheet says so.
- Both show the same states: an empty state when nothing is published, when Supabase is not configured (nothing is called), or when the person is not a member; a safe error with a retry for anything else.
- They read only the latest published snapshot. **No body metrics appear anywhere in the report**: not in the leaderboard, not in the sheet, not in the snapshot.

`/home?report=1` (from the weekly report notification) opens the week in full once the report is known, and does nothing when none is published.

A published report changes only when the next one is published, so it stays fresh until then (the newest report's week plus 13 days, 23:55 IST, with a short grace; every few minutes when a publish is late or nothing is published), instead of being read again on every focus. The stored snapshot is checked by a small hand-written function, which refuses an unknown shape and copies only the known keys (no schema library on Home).

Home puts the week's progress and the leaderboard side by side from `md` up and stacks them on phones. Membership (a line with the counts; its lists load when the sheet opens) and the feed sit below.

## Judgement calls

These are decisions made without the owner's answer. Each one is easy to change.

1. Leaderboard sleep target. The owner did not define it for the leaderboard. A member hits the sleep target when sleep is 7 or more on every day of the week (`sleep_days = 7`). The three targets are then sleep, workout and steps, each met or not met.
2. The report is not in the feed. It shows in the Home top row only. A separate, short recap card with awards is posted to the feed when the report is published ([D-59](../decisions.md#d-59-the-weekly-recap-card)); it links back here.
3. Publishing never runs early. The publish function itself refuses a week before its Sunday 23:55 IST, for every caller, not just the schedule. The owner asked for this as a rule; the check is in the database.
4. Body baseline for the first week. A member with no earlier weekly entry measures this week against the join baseline. A member who has earlier entries but skipped last Monday gets no weekly change (null), not a change against the join baseline. The overall change is always against the join baseline.
5. The body columns in the RPC include last Monday's values (`prev_*`), which are the weekly baseline. They are shown in the database only; the app does not show body changes in the report.
6. Snapshot names. Display names are stored when the report is published. A later rename does not change an old report.
7. Streaks are stored with the snapshot and chain from earlier snapshots (see the database section). The streak on Home is the one stored when that week was published, so neither the week in progress nor later data changes it. A week with no published report is skipped: the streak carries on from the latest earlier snapshot. This is the owner's decision (15 Dec 2026).
8. Score rounding: the score is rounded to the nearest whole percent, with halves rounded up.
9. `service_role` also loses execute on the new functions, which is stricter than the existing pattern. The publish function is reached only through pg_cron, which runs as the database owner.
10. "Names only" on the leaderboard is read as "no emails and no other personal data". The card also shows each person's targets hit and streak, because the ranking depends on them.
11. The schedule is written in UTC because pg_cron reads cron expressions in UTC. If the hosted project's pg_cron is set up to another zone, the expression must change.
12. Members removed after publish. A member removed from the group after a week was published keeps their row in that week's snapshot. Their body changes are read live and joined to current memberships, so they have none. Kept as is.

## The recap card

When a week is published, a trigger writes one `recap` post to the feed: five awards (Most consistent, Streak
keeper, Most-hyped post, Sleep champion and the roast, Couch MVP), from behaviour only, never body changes.
The schedule and `publish_weekly_report()` are unchanged. It has no author, sends no new-post notification
(this report's own notification already tells the group), and can be reacted to and commented on.
Ties, minimums and copy are in [feed.md](feed.md#the-weekly-recap).

## Not built

- No feed post of the report itself (judgement call 2); the recap card is a summary that links to it.
- No group history page. The check-in history and the week-by-week strip on Progress show only the signed-in member's own line for each of the last 52 published weeks, read with `own_report_weeks`, which returns only that line; other members' past weeks are not shown anywhere.
- The week in progress shows only as ranks and day counts on the leaderboard, never as a report; the live counts come from the database function `weekly_live_standings()`, which reuses `weekly_metrics_for`.
- No recalculation of a report after it is published. Publishing is one-shot by design.
- No retry of a missed cron run. If the job does not run on a Sunday, the Ghost can publish that week from the Ghost console (**Publish missed report**, [D-46](../decisions.md#d-46-the-ghost-dashboard-and-the-admin-log)) once it is past 23:55 IST; the function refuses anything earlier.
- The pg_cron job is created only where the extension exists. Confirm it on the hosted project after the owner applies the migration; this repository does not apply migrations.

## Tests

- `supabase/tests/weekly-report.test.mjs`: who can read and call what; the sleep, workout and steps rules; the sample week's targets and score; the streak (a run, a break, sleep not counting, the 104-week cap); publishing (once, not early, Mondays only, no client writes); the stored streak chaining through snapshots, a missed week resetting it to 0, and a snapshot and its streak not changing when data changes after publish; body changes (weekly, overall, first week, blanks); the pg_cron block being skipped without pg_cron; the privilege list.
- `supabase/tests/home-checkins.test.mjs`: the 23:55 publish rule, the new schedule, and the live standings (the same numbers as the report's own counting, no body data, members and the Ghost only).
- `src/features/weekly-report/`: the leaderboard order and tie-break, both views and the switch, the links, how long a report stays fresh; the streak, body and empty states; day counts shown uncapped with the target beside them; "not logged"; no emails; safe errors; the service's mapping, which drops any unknown key.

Not covered: the real pg_cron job on the hosted project, real timing at 23:55 IST, the real RLS on the hosted project, and browser layout.
