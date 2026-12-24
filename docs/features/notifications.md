# Notifications

In-app notifications for members: a bell in the topbar with an unread count, a panel with the newest notifications, and two preferences on the profile page. Code lives in `src/features/notifications/`. The database rules are in the migration `supabase/migrations/20261215180000_notifications.sql`, and the tests for them are in `supabase/tests/notifications.test.mjs`.

Notifications are in-app, and members can also get them on their phone (web push, opt-in). There is no email, ever. The phone part is in [Phone notifications](#phone-notifications-web-push).

## What exists

- **The bell.** A 44-pixel button in the topbar. Its accessible name includes the unread count ("Notifications, 3 unread"), and the badge shows it too. It opens a panel with the newest 50 notifications, with the copy from `copy.ts` and the time of each. Unread rows have a dot and a hidden "Unread" label. **Mark all as read** marks the caller's unread rows. Escape closes the panel and returns focus to the bell. The count and the list are read again when the window regains focus.
- **Empty, loading and error states.** "All quiet. Suspiciously quiet." when there is nothing. A safe message with a retry when a read fails. A failed "mark all" shows a safe message, never the server text.
- **The two preferences.** In the notification settings, opened from the bell (they used to sit on the profile page, which is now deliberately simple): **Activity notifications** ("Group posts and milestones") and **Accountability nudges** ("Reminders for your commitments"). Both are on by default. A change saves both values at once. A failed save leaves the switch where it was and says so. The settings are not shown to anyone who is not a member.
- **Who sees it.** Members only. The Ghost is an admin and not a member, so the Ghost sees no bell, no notification settings, and makes no notification calls.

## Which events notify

| Event                                        | Recipient                                                                       | Kind                | Follows  |
| -------------------------------------------- | ------------------------------------------------------------------------------- | ------------------- | -------- |
| Someone reacts to a post                     | The post's author                                                               | `reaction`          | Activity |
| Someone comments on a post                   | The post's author                                                               | `comment`           | Activity |
| Someone posts to the group                   | Every current member except the author                                          | `post`              | Activity |
| A new membership proposal                    | Every current member except the proposer                                        | `proposal`          | Activity |
| A membership decision (approved or rejected) | The proposer                                                                    | `decision`          | Activity |
| A weekly report is published                 | Every current member with Activity notifications on                             | `weekly_report`     | Activity |
| The 11 PM IST check-in reminder              | Members who have not saved today's (IST) check-in                               | `checkin_reminder`  | Nudges   |
| The Monday 8 AM IST weigh-in reminder        | Members who have not saved this IST week's weekly entry (not the join baseline) | `weigh_in_reminder` | Nudges   |

A published weekly report notifies every current member with Activity notifications on. The trigger is `weekly_reports_notify` in `20261216100000_history_and_alerts.sql`, and `supabase/tests/history.test.mjs` covers it.

Nobody is notified of their own action. A reaction or comment on your own post notifies no one, and a new post notifies everyone except its author. A daily check-in does not notify the group; only the 11 PM reminder reaches members who have not checked in (see [D-41](../decisions.md#d-41-new-posts-notify-the-group)).

## What it reads and writes

| Table or call                   | Who          | Read                                                              | Write                                                           |
| ------------------------------- | ------------ | ----------------------------------------------------------------- | --------------------------------------------------------------- |
| `notifications`                 | A member     | Own rows only, through the `notifications` select policy          | Only `read_at`, on own rows, through the update policy          |
| `notification_list()`           | A member     | Own rows, newest first, at most 50, with the actor's display name | None                                                            |
| `mark_notifications_read()`     | A member     | None                                                              | Sets `read_at` on own unread rows, returns how many             |
| `notifications` (count)         | A member     | Head count of own rows with no `read_at`                          | None                                                            |
| `notification_preferences`      | A member     | Own row only                                                      | Insert and update of own row: the two booleans and `updated_at` |
| Triggers and reminder functions | The database | Reads posts, memberships, check-ins and weekly entries            | Insert into `notifications`                                     |

Nothing reads an email. The actor is shown by display name only.

## What the database enforces

- **A reaction that is toggled off and on again does not add a second unread notification.** If the recipient already has an unread reaction notification for the same post and actor, the trigger skips the insert. Comments are not de-duplicated.
- **Clients cannot insert or delete notifications.** Rows come only from security definer triggers and the reminder functions. Clients have no insert or delete privilege, and the policies do not allow it either.
- **A recipient sees only their own notifications** and can change only `read_at`, and only on their own rows.
- **Preferences are per member.** A member reads, inserts and updates only their own row, and only the two booleans and `updated_at`. No one can read or change another person's preferences, and no one can delete a preference row.
- **Only members receive notifications.** Every trigger and reminder checks the recipient is a current member before writing. A removed member's notifications are never written, and a non-member gets nothing.
- **A missing preference row means on.** Every trigger and reminder checks the matching switch through one helper, `wants_notification`. No row, or a row with the switch on, notifies.
- **Visitors get nothing.** Anon has no privilege on either table, and no new function is granted to anon.
- **Functions are hardened the same way as the rest of the schema.** Each function has `search_path = ''`, schema-qualified names, and is revoked from public, anon and authenticated. Only `notification_list()` and `mark_notifications_read()` are granted back, to authenticated. The triggers and the reminders are not callable by any client.
- **The reminders are idempotent.** The check-in reminder writes at most one row per member per IST day. The weigh-in reminder writes at most one per member per IST week.

## Scheduling

`pg_cron` runs the two reminders:

- `checkin-reminders` at `30 17 * * *` (17:30 UTC, which is 11 PM IST every day; it was `30 16 * * *`, 10 PM, until [D-64](../decisions.md#d-64-check-ins-close-at-1155-pm-the-reminder-moves-to-11-pm-and-the-report-waits-for-them), which rescheduled the same job by name). It is the only reminder: check-ins close at 11:55 PM IST
- `weigh-in-reminders` at `30 2 * * 1` (02:30 UTC on Monday, which is 8 AM IST on Monday)

The migration creates the extension and these two jobs only where `pg_cron` is available. Where it is not (the PGlite test database), that block is skipped, and the migration still runs. The job text contains no secret and no project reference.

## Phone notifications (web push)

A member turns on phone notifications in the notification settings (the bell), under the two switches. Each browser, or
each Home Screen app on iPhone, gets its own subscription. The design is
[D-38](../decisions.md#d-38-phone-notifications-by-web-push-a-database-trigger-and-an-edge-function).

- **How a notification reaches a phone.** Every row written to `notifications` fires the
  `notifications_push` trigger, which calls the `send-push` Edge Function through `pg_net`. The function
  reads the notification by id, finds the recipient's subscriptions, and sends one Web Push message per
  device. A device the push service reports as gone (404 or 410) is removed.
- **The phone message is neutral.** It is one fixed line per kind, in `supabase/functions/send-push/message.ts`,
  for example "Someone rated your post." It names no one and uses no roast copy, because a lock screen
  shows it to anyone nearby. The roast copy stays in the app.
- **Only what the bell gets is pushed.** A row is written only when its recipient wants it, so the two
  switches also control phone notifications. There is no separate phone switch.
- **iPhone and iPad.** Web push works only for The Mirror added to the Home Screen, on iOS 16.4 or later.
  Outside that, the card explains how to add it instead of showing a button. The permission prompt appears
  only after a tap.
- **A failed push never loses a notification.** The row is written first, so the bell still shows it. A
  push that fails is not retried; the trigger's errors are logged as warnings only.
- **Secrets stay server side.** The VAPID private key is only in the function's secrets. The public key
  is the one value in the app (`VITE_VAPID_PUBLIC_KEY`), and the build refuses a value that does not look
  like a public key. The trigger reads the function URL and the shared secret from Vault.
- **Setup and the list of files:** see [database.md, Web push](../database.md#web-push-phone-notifications).

Files: `supabase/migrations/20261216150000_post_notifications.sql` (the `post` kind and its trigger), `supabase/migrations/20261216130000_web_push.sql`, `supabase/functions/send-push/`,
`public/push-sw.js`, `src/features/notifications/push/`,
`src/features/notifications/services/browser-push-service.ts`,
`src/features/notifications/components/PhoneNotifications.tsx`, and the three
`supabase/tests/web-push-*.test.mjs` files.

## Judgement calls

These were decided by me, not by the owner. Each one can be reversed.

1. **The weekly report follows the Activity switch, not Nudges.** It is a news item about the group, not a reminder, so a member with Activity notifications off gets no weekly report notification.
2. **A decision also notifies when an admission closes the proposal.** If the admin admits the candidate directly, the open proposal is closed as approved, and the proposer is told. The decision notification is written by the same trigger either way.
3. **Decision copy does not say approved or rejected.** The line points to Home for the verdict, so a rejection is not announced in the bell.
4. **Proposal copy does not name the candidate.** A notification stores no name for the person put up for a vote, so the copy says "someone".
5. **Each reaction and each comment makes its own notification**, except that a reaction toggled off and on again while still unread is not repeated. The preference is called "Group posts and milestones", which suggests grouping, but grouping is not built.
6. **Reminders and decisions have no actor.** Their `actor_id` is null.
7. **The unread count is a count of all unread rows**, not only the 50 that the list shows.
8. **The list refuses a non-member** with an error, rather than returning nothing. The app never asks as a non-member: the bell and the card are hidden first.
9. **The preference card is hidden from non-members.** The Ghost does not see a card that would do nothing.
10. **Existing members get a preference row when the migration runs.** Later members get one when they first save a switch. Before that, the missing row counts as on, so no member needs a row to receive notifications.
11. **A kind this build does not know is dropped in the app**, not shown with the wrong words.
12. **Notifications are never deleted.** Rows accumulate; the list caps at 50 but the table has no pruning.
13. **The proposer is told of their own decision.** This is a judgement call the owner can reverse; this pass made no code change for it.
14. **New posts notify each member with Activity on, one row per post.** This is what the Activity switch promises ("Group posts and milestones"). It is not grouped, so several posts mean several notifications.
15. **Clients can write `updated_at` on their own preference row.** The app sends it, so the grant keeps it rather than a trigger setting it. The write can only set a time on the caller's own row, so it is accepted as is.

## Copy

All notification copy is in `src/features/notifications/copy.ts`. The owner approved it on 16 Dec 2026, and the eleven lines for the `post` kind on 17 Dec 2026. The tone is always roast: short, playful, never cruel, never about body shape. It names no one except the display name the database gives. To change a line, edit that file.

## Not built

- **Email.** Never.
- **Grouping** of repeated reactions and comments, and **pruning** of old rows. Pruning is handled by
  the one-year retention rule (see [database.md](../database.md#retention-one-year-of-history)).
- **Per-event preferences.** There are two switches, as the owner specified.

## Kinds and copy

Each kind has eleven roast lines in `src/features/notifications/copy.ts`. One line is picked at
random for each notification and stays the same for that notification (the pick is seeded by the
notification id). The kinds are `reaction`, `comment`, `proposal`, `decision`, `rating`,
`weekly_report`, `checkin_reminder` and `weigh_in_reminder`.

The tone is playful humiliation. The lines never mention anyone's body shape, and never mention an
email. The only name used is the actor's display name.

## Triggers added with the history migration

- **A rating** (`rating`) tells the author of the post, once for each rater. Changing a rating does not
  notify again. Nobody is told about their own rating.
- **A published weekly report** (`weekly_report`) tells every current member who has activity on.

## Files

- `supabase/migrations/20261215180000_notifications.sql`: the two tables, the policies, the grants, the triggers, the helper, the reminder functions, the two app functions and the guarded `pg_cron` block.
- `supabase/tests/notifications.test.mjs`: the database tests (PGlite).
- `src/features/notifications/`: `copy.ts` (the approved copy), `types/`, `services/` (the seam, the Supabase service, an inert one for unconfigured builds), `hooks/` (query keys and hooks, scoped by user id), `components/NotificationBell.tsx`, `components/NotificationPreferencesForm.tsx`, and the public entry `index.ts`.
- `src/components/layout/Topbar.tsx`: renders the bell beside the avatar.
- `src/features/notifications/components/NotificationSettingsSheet.tsx`: the settings, in a sheet opened from the bell. They used to be a card on Profile; Profile is now deliberately simple (see [D-39](../decisions.md#d-39-the-paper-and-ink-redesign)).
- `src/lib/supabase/database.types.ts`: the new tables and functions, in the generated shape.
- `src/test/fake-notification-service.ts`: an in-memory service for tests.

## Tests

- `supabase/tests/notifications.test.mjs`: the triggers (reactions, comments, proposals, decisions), no self-notification, no notification for a removed member or the Ghost, the preference switches (including a missing row), the upsert a client uses, reminders for members who have not checked in, the once-a-day and once-a-week rule, the nudges switch, reading and marking only own rows, no client insert or delete, anon gets nothing, function privileges, and the `pg_cron` block being skipped without the extension.
- `src/features/notifications/`: the bell (unread count in the accessible name, the list and its copy, mark all as read, Escape, keyboard, focus refetch, safe errors, no email, nothing for the Ghost or a non-member, no calls when Supabase is not configured), the switches (defaults, saved values, a change saving both values, a failed save, a load failure), and the Supabase mapping (unknown kinds dropped, no email selected, defaults when no row, upserts, safe errors).
- The switches are tested through the settings sheet (they are saved for the signed-in person).
