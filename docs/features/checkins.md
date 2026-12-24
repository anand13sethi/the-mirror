# Check-ins

The daily check-in, the weekly body check-in and the join baseline, and the Progress screen that shows them. Code lives in `src/features/checkins/` (the data and the forms) and `src/features/progress/` (the screen and the counts). The route `src/routes/progress.tsx` only renders the screen.

The database is the authority: [database.md](../database.md) describes the tables, the checks and the row level security. The owner's rules are in [product-notes.md](../product-notes.md).

## What exists

- **Today's check-in card (Home).** A dark, soft surface: "Due by 11:55 PM IST · reminder at 11 PM", "Close the loop.", and one **Check in** button that opens the short form (sleep hours, workout yes or no, steps in thousands) in a sheet. The form is fetched when the sheet is first opened, not with Home. Once saved the sheet closes, a calm toast says "Logged for Tuesday.", and the card turns deep moss and says what was logged (a blank reads "not logged", never zero). It cannot be edited or saved again. Saving also posts a check-in post to the feed, which the database does. If yesterday has no check-in the card says "Yesterday was not logged. Today still counts." The database accepts a check-in for today only, so yesterday cannot be filled in later.
- **The cut-off.** A check-in can be saved until 11:55 PM IST. From then to midnight the card says "Closed for today." and "Today's check-in closed at 11:55 PM. Tomorrow starts clean.", with no button and no form; a check-in saved before 11:55 PM still shows as logged. The database refuses a later save too ([D-64](../decisions.md#d-64-check-ins-close-at-1155-pm-the-reminder-moves-to-11-pm-and-the-report-waits-for-them)). The reminder, the only one, comes at 11 PM IST.
- **A review before the save.** The form ends with a short read-back ("Sleep 7.5h · Worked out · Steps not logged (counts as a miss). Save for good?") with **Save** and **Back**, because a saved check-in cannot be edited. Sleep over 14 hours gets a gentle "is it right?" on the form and again in the review, and still saves. Steps typed as 1000 or more are read as a raw count and offered as thousands ("8500 → 8.5K?" with a **Use 8.5K** button) instead of an error. Saving is disabled while offline, with a line saying so (`src/lib/use-online.ts`).
- **Which day it is.** Home asks `useIstToday()`, which is worked out again when the app becomes visible, at midnight IST and at 11:55 PM (one shared timer), and the form works the day out again at the moment of saving, so an app left open overnight never saves yesterday or shows yesterday's card.
- **Checked in today (Home).** A row of the members' avatars, each with a tick once they have saved today's (IST) check-in, from `checked_in_today()`. It carries a name and a yes or no only, never a value, and members and the Ghost can read it. A person's avatar is faded until they have.
- **Links from notifications.** `/home?checkin=1` opens the check-in sheet when today's is not saved and the window is open, and does nothing otherwise; `/home?report=1` opens the weekly report. Home removes the parameter once it has looked at it, so a refresh does not repeat it.
- **This week (Home and Progress).** Three targets with the caller's own counts for the IST week (Monday to Sunday), as quiet rows with dots, the count over the target in the serif, and the status in words ("Target met", "2 to go"). Each row is also one sentence for a screen reader. Progress adds day-by-day dots with the actual values and a plain-language line for each:
  - Sleep: 7 hours or more, every day.
  - Workout: yes on 3 or more days. A workout post on a day counts as a yes for that day.
  - Steps: 8 thousand or more on 3 or more days.
  - A blank counts as a miss. The count shown is capped at the target; "Target met" appears when it is reached.
- **Body check-in (Progress).** Private to the person ("Only you can see this. It is never in the leaderboard."). The latest weekly entry and the starting baseline for weight, waist and body fat; a blank shows "Not logged" and is never scored. An action adds this week's values, once (the form is the Metrics mode on Update).
- **Body trends (Progress).** Calm private line charts for weight, waist and body fat over a chosen range, with the change in words. No red or green: a change is not good or bad here. The charts, the daily habit charts and the weigh-in sheet are described in [progress.md](progress.md).
- **Check-in history (Progress).** The last weeks, newest first, each "Complete", "In progress" or "Incomplete" with the missing days named, and the week's targets and streak from the published report when there is one. "See every day" lists each saved day of the last 365 days.
- **Baseline prompt.** Shown until the baseline is saved or hidden on this device. "Skip for now" hides it for the current visit only; it returns on the next visit. "Hide on this device" hides it on this device. The body check-in's "Add baseline" button opens the same form while no baseline is saved, even after the prompt is hidden.
- **Empty and error states.** Nothing saved yet, no weekly entry, no baseline, and a safe message with a retry when a read fails. Non-members see a members-only message instead of the screen.

## What it reads and writes

| Table or source                      | Read                                                               | Write                                    | Notes                                                                                                                    |
| ------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------------------------------------------------ |
| `daily_checkins`                     | The caller's rows for the IST week                                 | Insert one row for today                 | The client sends `day`; the policy requires it to equal the server's IST today, and a trigger refuses it from 23:55 IST. |
| `checked_in_today()`                 | Every member's name and whether they saved today's (IST)           | None                                     | The "Checked in today" row. Members and the Ghost only; no values.                                                       |
| `posts`                              | The caller's `update` posts in `workout` for the IST week, as days | None                                     | Used only for the workout yes and the pre-fill. The app never inserts posts.                                             |
| `body_checkins`                      | All of the caller's rows, newest week first                        | Insert one row (baseline or this week's) | The client sends the current IST week's Monday.                                                                          |
| Access (`is_member()`, `is_admin()`) | Through the access feature                                         | None                                     | Decides whether the screen loads its data at all.                                                                        |

Every read filters to the caller's own rows, even though row level security would let members read the whole group. The group report, the leaderboard and any other group view are not built here.

## What the database enforces

- Daily: one row per person per day, for today only (IST) and only until 23:55 IST (a trigger raises a clear error after that; the owner role, used for tests and repairs, is exempt), with no update or delete.
- Body: one baseline per person, and one weekly entry per person per week, for the current week only, with no update or delete.
- A refused save shows a neutral message. The raw server text is never shown.

## Blanks and counting

- Every field may be left blank. A blank is stored as `null`, never zero.
- Counting is pure and lives in `src/features/progress/summary.ts`:
  - Sleep counts when the value is 7 or more. 6.9 is a miss.
  - Steps count when the value is 8 or more. A blank is a miss.
  - Workout counts a day once when the check-in says yes or a workout post exists that day.
  - Only days inside the week count.

## Not built yet

- The 11 PM IST check-in reminder and the Monday 8 AM IST weigh-in reminder are built as in-app notifications (see [notifications.md](notifications.md)). The weekly report, the streak, the weekly score and the leaderboard are in [weekly-report.md](weekly-report.md).
- The Vanity tab and the Fitness and Body tabs as separate views.
- Editing a saved check-in, and any group view of other people's check-ins.

## Decisions to confirm

- A save with every field blank is allowed, as the rules say blanks are allowed. It still counts as the day's (or the week's) one save, so it cannot be redone.
- The workout count includes workout posts, because the rules say a workout post counts as a yes.
- The "Hide on this device" choice for the baseline prompt is stored in the browser's local storage, keyed by the person's id. It is not stored in the database.

## Files

- `src/features/checkins/`: types, the IST day helpers, the zod schemas, the service (Supabase and an inert one), the query hooks (including `useIstToday`), the check-in card, the "Checked in today" row and the two forms.
- `src/features/progress/`: the screen, the charts, the cards, the baseline prompt and the pure counting in `summary.ts` (see [progress.md](progress.md)).
- `src/test/fake-checkin-service.ts`: a stateful fake service for tests.

## Tests

`npx vitest run src/features/checkins src/features/progress` covers the schemas (raw step counts, long sleep), the IST helpers and the cut-off edges (11:54 open, 11:55 closed, midnight open again), the shared day clock (midnight rollover, waking from sleep), the card (open, closed, links), the "Checked in today" row, the Supabase service mapping (including the neutral refusals), both forms (validation, blanks as null, one save, safe errors) and the screen (targets from fake rows, "not logged", the baseline prompt, no email, safe errors). All data is fake.
