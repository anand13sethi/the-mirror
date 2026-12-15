# Check-ins

The daily check-in, the weekly body check-in and the join baseline, and the My Progress screen that shows them. Code lives in `src/features/checkins/` (the data and the forms) and `src/features/progress/` (the screen and the counts). The route `src/routes/progress.tsx` only renders the screen.

The database is the authority: [database.md](../database.md) describes the tables, the checks and the row level security. The owner's rules are in [product-notes.md](../product-notes.md).

## What exists

- **Today's check-in card.** Opens a short form (sleep hours, workout yes or no, steps in thousands). Once saved, it shows the saved values and cannot be edited or saved again. Saving also posts a check-in post to the feed, which the database does.
- **This week.** Three targets with the caller's own counts for the IST week (Monday to Sunday):
  - Sleep: 7 hours or more, every day.
  - Workout: yes on 3 or more days. A workout post on a day counts as a yes for that day.
  - Steps: 8 thousand or more on 3 or more days.
  - A blank counts as a miss. "Target met" appears when a target is reached.
- **Body.** The latest weekly entry and the baseline. A blank shows "not logged" and is never scored. A "Log this week" form adds this week's entry, once.
- **Baseline prompt.** Shown until the baseline is saved or hidden on this device. "Skip for now" hides it for the current visit only; it returns on the next visit. "Hide on this device" hides it on this device. The Body card's "Add baseline" button opens the same form while no baseline is saved, even after the prompt is hidden.
- **Empty and error states.** Nothing saved yet, no weekly entry, no baseline, and a safe message with a retry when a read fails. Non-members see a members-only message instead of the screen.

## What it reads and writes

| Table or source                      | Read                                                               | Write                                    | Notes                                                                           |
| ------------------------------------ | ------------------------------------------------------------------ | ---------------------------------------- | ------------------------------------------------------------------------------- |
| `daily_checkins`                     | The caller's rows for the IST week                                 | Insert one row for today                 | The client sends `day`; the policy requires it to equal the server's IST today. |
| `posts`                              | The caller's `update` posts in `workout` for the IST week, as days | None                                     | Used only for the workout yes and the pre-fill. The app never inserts posts.    |
| `body_checkins`                      | All of the caller's rows, newest week first                        | Insert one row (baseline or this week's) | The client sends the current IST week's Monday.                                 |
| Access (`is_member()`, `is_admin()`) | Through the access feature                                         | None                                     | Decides whether the screen loads its data at all.                               |

Every read filters to the caller's own rows, even though row level security would let members read the whole group. The group report, the leaderboard and any other group view are not built here.

## What the database enforces

- Daily: one row per person per day, for today only (IST), with no update or delete.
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

- The form is reached from the Progress screen only. The 10 PM IST check-in reminder and the Monday 8 AM IST weigh-in reminder are built as in-app notifications (see [notifications.md](notifications.md)).
- The weekly report (Sunday), the streak, the weekly score and the leaderboard.
- Check-in history, the Vanity tab and the Fitness and Body tabs as separate views.
- Editing a saved check-in, and any group view of other people's check-ins.

## Decisions to confirm

- A save with every field blank is allowed, as the rules say blanks are allowed. It still counts as the day's (or the week's) one save, so it cannot be redone.
- The workout count includes workout posts, because the rules say a workout post counts as a yes.
- The "Hide on this device" choice for the baseline prompt is stored in the browser's local storage, keyed by the person's id. It is not stored in the database.

## Files

- `src/features/checkins/`: types, the IST day helpers, the zod schemas, the service (Supabase and an inert one), the query hooks and the two forms.
- `src/features/progress/`: the screen, the cards, the baseline prompt and the pure counting in `summary.ts`.
- `src/test/fake-checkin-service.ts`: a stateful fake service for tests.

## Tests

`npx vitest run src/features/checkins src/features/progress` covers the schemas, the IST helpers, the Supabase service mapping (including the neutral refusals), both forms (validation, blanks as null, one save, safe errors) and the screen (targets from fake rows, "not logged", the baseline prompt, no email, safe errors). All data is fake.
