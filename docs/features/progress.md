# Progress: charts, weigh-in, goals, ratings, export and photos

The Progress screen (`/progress`) and the parts of Home and Profile that belong to it. Code lives in
`src/features/progress/`; the check-in forms and data stay in `src/features/checkins/`. Decisions:
[D-70 to D-75](../decisions.md#d-70-progress-charts-over-a-chosen-range-and-a-lighter-past-weeks-read).
The database rules are in [database.md](../database.md).

Everything on this screen is the signed-in member's own. Body values (weight, waist, body fat),
progress photos, received ratings and a weight goal are never in the feed, the leaderboard, a report
or a notification, and never in another member's or the Ghost's view. The code only ever asks for the
caller's own rows, and row level security is the real boundary.

## What the screen shows, top to bottom

1. **This week so far.** Three rings (sleep, workouts, steps) with the count over the target, and
   seven day markers for the week. The targets and counting are the existing `TARGETS`, `countWeek`
   and `weekDayStates` in `summary.ts`; nothing about them changed.
2. **Body check-in and the baseline prompt.** The latest weekly values and the starting point. The
   "Add" buttons open the weigh-in sheet on this page instead of leaving it.
3. **Time range.** `1M`, `3M`, `6M`, `1Y`, `All`. The default is 3M. The choice is remembered on this
   device, per person (`localStorage`, `themirror.progress-range.<user id>`), and nothing is sent
   anywhere. A sticky bar keeps the control in reach while scrolling.
4. **Body trends.** One line chart each for weight, waist and body fat, all visible at once (no tabs).
   A week with no entry is a dashed bridge with a hollow marker and the key says "Not logged"; the
   starting point is a ring. Each chart has horizontal gridlines with labels, x labels that thin out
   to fit the width, and a latest value with its change in neutral words ("1.8 kg lower than the
   week of 28 Sept"; never better, worse, good or bad).
5. **Daily habits.** Sleep and steps as bars with a dashed target line, workouts as a grid (a column
   per week, Monday at the top), over the chosen range. A day with nothing logged is a dashed empty
   outline, never a zero. For ranges longer than 35 days the bars are Monday-week averages of the days
   that were logged, and the caption says so ("Each bar is one week: the average of the days
   logged"). A "Week by week" strip shows the last published weeks, three marks per week (sleep,
   workouts, steps), with the streak in words.
6. **My ratings.** What other members scored your Showing off posts, as one chart per category
   (Face & Skin, Hair, Presentation), in a fixed 1 to 5 scale. No rater is named.
7. **Progress photos.** One private photo a week, a grid, and a then-and-now comparison.
8. **Check-in history.** The recent weeks, and a "See every day" disclosure. The table of every saved
   day is built only when it is opened.

Every chart is plain SVG in React (no charting dependency), uses the design tokens (neutral ink plus
the one moss accent), and has a visually hidden table with the same numbers. A chart is one tab
stop: arrow keys, Home and End move between points, Escape closes the tooltip, and a status line
(`aria-live`) says the value, the week and the change. Pointer and keyboard show the same tooltip,
which never leaves the chart. Motion respects `prefers-reduced-motion`. Layouts are built at 320 px
first; touch targets are 44 px or more.

## Home and the weigh-in (UX5)

- `<WeighInDue />` (exported from the progress feature, one line in `src/routes/home.tsx`) shows a
  quiet line when this week's weigh-in is still open, with a button that opens the weigh-in sheet
  right there. It shows nothing for a non-member or the Ghost, while loading, when the read fails and
  once the week's values are saved, and it never shows a number.
- Progress opens the same sheet from its buttons. The link `/progress?weighin=1` opens it too and
  then removes the parameter from the address, so a refresh or back does not open it again.
- "Skip the starting point" in the sheet is remembered per person on this device
  (`themirror.baseline-skipped.<user id>`) and can be undone from the weekly form. "Hide on this
  device" on the baseline prompt now also remembers the skip.

## Past weeks without the whole report (P8)

Progress used to download up to 52 full weekly reports, with every member's line, and keep its own.
`own_report_weeks(p_limit)` returns only the caller's own line from each published report.
`useOwnPastWeeks` (in `weekly-report`) calls it through `listOwnWeeks`. The every-day table is
loaded and built only when it is opened.

## Goals (N8)

One personal goal per member: workout days, step days or sleep nights a week (1 to 7), or a target
weight, with an end date at most a year away. The table is `member_goals`.

- A **habit goal** is visible to the other members as a sentence with an end date ("Work out on 4 days
  a week. Through 31 Jan.") in "Goals in the circle", never with anyone's numbers.
- A **weight goal** is visible to its owner only: the policy hides it from the circle and from the
  Ghost, the card says "Private", and the circle list never asks for it.
- Progress is worked out in the app from the owner's own check-ins: habit goals count whole weeks and
  this week so far; a weight goal says how far along it is in neutral words.
- Changing a goal starts it again from today (a trigger restarts `starts_on`); the form says so.
- Where: the **My goal** card and **Goals in the circle** on Profile, for members only. The same
  **My goal** card is on Progress.

## My ratings (N10)

`my_received_ratings()` returns one row per Showing off post of the caller with the average of each
category and how many people rated it. Individual ratings stay behind the existing functions; this
one hides the raters entirely, so it adds no exposure. Two posts on the same day are joined into one
point weighted by how many people rated each. The section says scores are subjective impressions.

## Export my data (N11)

On Profile, for members. `export_my_data()` builds one JSON document from the caller's own rows: the
profile name, their posts, daily and body check-ins, the ratings they received (rater by display
name only), their goal, and the weeks that have a progress photo. It reads nothing about anyone else
and never an email address. **Download everything (JSON)** saves that document; **Check-ins only
(CSV)** saves the daily check-ins (a missing reading is an empty cell, never a zero). The file is
made in the browser and not sent anywhere. Photo files are not included.

## Private progress photos (N13)

- Bucket `progress-photos` (private, JPEG, PNG and WebP, 5 MB), path `<your id>/<uuid>.<ext>`. The
  storage policies and the `progress_photos` table both allow the owner only. There is no admin
  policy, so the Ghost has none either.
- One photo per person per week (`unique (user_id, week_start)`), added for the current IST week.
- The photo is resized on the device with the composer's rules (`photo-resize.ts`; the progress
  service loads them with a dynamic import), uploaded, then its row is saved. If the row is refused
  the file is removed again.
- Links are signed for an hour, per visit. A photo that cannot be linked shows "This photo can't be
  shown right now."
- Removing a photo deletes the row; a trigger queues the file in `photo_removals` (with its bucket)
  and the daily `cleanup-photos` function removes it. Rows older than a year are purged by the
  nightly retention job, and their files are queued the same way.
- Photos are never in the feed, a report, a notification or a post.

## Files

- Geometry and logic (pure, tested): `ranges.ts`, `series.ts`, `trends.ts`, `habits.ts`,
  `week-grid.ts`, `goals.ts`, `my-ratings.ts`, `export-data.ts`, `history.ts`, `summary.ts`.
- Charts: `ChartFrame.tsx` (keyboard, tooltip, status line), `LineChart.tsx`, `BarChart.tsx`,
  `WorkoutChart.tsx`, `PastWeeksStrip.tsx`, `HabitBars.tsx`, `use-chart-width.ts`.
- Screen and cards: `ProgressScreen.tsx`, `BodyTrends.tsx`, `HabitCharts.tsx`, `RangeBar.tsx`,
  `MyRatings.tsx`, `ProgressPhotos.tsx`, `CheckinHistory.tsx`, `WeekSection.tsx`,
  `BodyCheckinPanel.tsx`, `BaselinePrompt.tsx`.
- Home and Profile parts: `WeighInDue.tsx`, `WeighInSheet.tsx`, `GoalSection.tsx`, `GoalCard.tsx`,
  `GoalForm.tsx`, `CircleGoals.tsx`, `ExportSection.tsx`.
- Data: `services/` (the interface, the Supabase service, an inert one), `hooks/use-progress.ts`.
  Query keys start with `['progress', <user id>, ...]` and are not persisted to the device.
- Test fake: `src/test/fake-progress-service.ts`. Preview sample data: `src/dev/preview-data.ts`.

## Loading

The Progress screen, the goal card and the export are loaded where they are shown (`React.lazy` in
the feature's public entry). Home loads only the week rows, the weigh-in line and the small data
code; the weigh-in sheet is fetched the first time its button is pressed. No chart code is on Home.

## Tests

`npx vitest run src/features/progress` covers the geometry (scales, ticks, bridges, nearest point),
the range and bucketing logic, the neutral wording, goal progress, the CSV, the Supabase service
mapping, and the components: the screen (every section, "not logged", range changes, the deep link,
safe errors), `WeighInDue`, the goal card and form, the export, the ratings and the photos. The
database rules are in `supabase/tests/progress-goals.test.mjs`, `progress-reads.test.mjs` and
`progress-photos.test.mjs` (PGlite). All data is fake.

## Not built

- Editing or backdating a check-in (daily check-ins cannot be edited).
- A goal for a body measure other than weight, or more than one goal at a time.
- Photo files in the export, and any sharing of a progress photo.
- Charts for other members, or a group history page.
