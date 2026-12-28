# Database

> Docs index: [README](../README.md#docs-index). Related: [architecture](architecture.md), [auth](auth.md), [environment-setup](environment-setup.md), [decisions](decisions.md#d-34-database-foundation-single-group-row-level-security-no-edit-check-ins), [product-notes](product-notes.md).

The database is a hosted Supabase Postgres project. The schema lives in
[`supabase/migrations/`](../supabase/migrations/) and is written for one friend group. This page
describes what is in it, who can read and write what, how the owner applies it, and how it is tested.
The UI that uses it so far is the [access gate](auth.md#the-access-gate-membership), which calls `is_member()` and `is_admin()` and reads no table, and the membership card on Home ([membership by proposal and vote](#membership-by-proposal-and-vote)). The core schema migration was applied to the hosted project on 15 Dec 2026 and
its post-apply checks matched; what is still unverified is listed under [Not verified](#not-verified).

## The model in one paragraph

Everybody who signs up gets a **profile**. An account is not a membership: a person is in the group
only when a row exists in **`memberships`**. A signed-in non-member sees only their own profile
(this is [D-10](decisions.md#d-10-registration-model-an-account-is-not-a-membership)). The **Ghost**
is an account listed in **`app_admins`**; it administers (admits and removes members, deletes
content) but is not a member, so it does not post, check in or appear on the leaderboard. A database
rule stops an account from being both.

## Tables

| Table                  | One row is                                | Notes                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| ---------------------- | ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `profiles`             | a person (one per auth user)              | `display_name` (1 to 40 characters, trimmed). **No email column**: email stays in `auth.users`. Created by a trigger on `auth.users`, plus a backfill.                                                                                                                                                                                                                                                                                                             |
| `app_admins`           | a Ghost account                           | Written only by the owner with SQL. No client privileges at all.                                                                                                                                                                                                                                                                                                                                                                                                   |
| `memberships`          | a member of the single group              | `joined_at`, and `admitted_by` (the member who proposed the candidate, or the admin who admitted them directly; empty if the proposer was deleted before the vote passed, or if the owner added them with SQL). Written only through the admission functions below (the admin functions and the vote that passes).                                                                                                                                                 |
| `membership_proposals` | a proposal to admit one waiting account   | `candidate_id`, `proposed_by`, `status` (`pending`, `approved`, `rejected`), `decided_at`, `admitted_directly` (true when an admin admitted the person directly, or the owner added them with SQL, which closed the proposal; the card says "Admitted by an admin"). One pending proposal per candidate (partial unique index). Written only through the functions below.                                                                                          |
| `proposal_votes`       | one member's vote on one proposal         | Primary key `(proposal_id, voter_id)`, `vote` (true = yes), `updated_at`. Written only through `vote_on_proposal`. Secret: no client can read it.                                                                                                                                                                                                                                                                                                                  |
| `posts`                | a feed item                               | `kind` is `update`, `showing_off`, `checkin`, `poll` or `recap`. Category, photo and text rules are table constraints (see [Posts](#posts)). Text can be edited for 10 minutes ([D-57](decisions.md#d-57-post-text-can-be-edited-for-10-minutes-reverses-d-34-for-posts-only)); nothing else is.                                                                                                                                                                   |
| `daily_checkins`       | one person's check-in for one IST day     | `sleep_hours`, `workout`, `steps_k` (steps in thousands), all nullable. Unique per person per day. A trigger posts it to the feed as a `checkin` post, whose body (what was logged, and the wins and losses) is written from the check-in ([D-42](decisions.md#d-42-the-check-in-post-says-what-was-logged-with-a-wins-and-losses-line)).                                                                                                                          |
| `body_checkins`        | a join baseline or a weekly body check-in | `weight_kg`, `waist_cm`, `body_fat_pct`, all nullable ("not logged"). `week_start` is the Monday of the IST week. One join entry per person, one per week. **Private to its owner** ([D-44](decisions.md#d-44-body-metrics-are-readable-by-their-owner-only)).                                                                                                                                                                                                     |
| `member_goals`         | a member's one personal goal              | `kind` (`workout_days`, `step_days`, `sleep_nights` or `weight_kg`), `target` (1 to 7 days a week, or 20 to 400 kg), `starts_on` (set to today by the database, and again whenever the goal changes), `ends_on` (at most a year after the start). Primary key `user_id`, so one per person. A habit goal is readable by members and the Ghost; a weight goal only by its owner, the Ghost included. Written only by its owner, and never `user_id` or `starts_on`. |
| `progress_photos`      | one private progress photo of one week    | `user_id`, `week_start` (the Monday of the IST week it was added in), `path` (`<user id>/<uuid>.<webp, jpg or png>`). One per person per week. **Owner only: members, the Ghost and everyone else have no access.** The file is in the private `progress-photos` bucket.                                                                                                                                                                                           |
| `poll_options`         | one option of a poll                      | `post_id`, `sort_order` (1 to 4), `label` (1 to 60 characters). Written only by `create_poll`. See [Polls](#polls).                                                                                                                                                                                                                                                                                                                                                |
| `poll_votes`           | one member's vote in one poll             | Primary key `(post_id, user_id)`, `option_id`. Written only by `vote_in_poll`. Members and the Ghost can read it: votes show names.                                                                                                                                                                                                                                                                                                                                |
| `reactions`            | one emoji on one post by one person       | Primary key `(post_id, user_id, emoji)`. The emoji is one of six, below.                                                                                                                                                                                                                                                                                                                                                                                           |
| `comments`             | a comment on a post                       | 1 to 500 characters.                                                                                                                                                                                                                                                                                                                                                                                                                                               |

Enums: `post_kind` (`update`, `showing_off`, `checkin`, `poll`, `recap`); `update_category` (`general`, `workout`,
`walking`, `meal`, `personal_best`, the wireframe's Update categories; there is no group challenge for now, and adding an enum value later is a small migration);
`showing_off_category` (`face_skin`, `hair`, `lifestyle_presentation`, `outfit`, `grooming`).

The reaction emoji are 🔥 💪 👏 😂 💀 🙌 (a `check` constraint; change the set with a new migration).

Rules the database enforces, so the app cannot get them wrong:

- **Check-ins are for today only (IST) and are never edited.** A daily check-in can be inserted only
  with `day = ist_today()`, once per person per day; there is no update or delete privilege for
  anyone. Body check-ins are the same for the current IST week. Blank fields are stored as `null`.
  What a blank counts as is a scoring question for a later migration; the tables only store it.
- **A `checkin` post is created by a trigger**, never by a client.
- **Photos have one exact path.** A post's `photo_path` is `<author id>/<uuid>.<webp|jpg|png>` (lower-case
  uuid, no folders, no `..`), checked by `is_photo_path()` in the posts constraint and the storage upload
  policy ([D-48](decisions.md#d-48-one-strict-photo-path-everywhere)).
- **An admin cannot be a member**, in either direction (two triggers).
- **Check-ins, comments and reactions have no update path, and a post has one only for its text, for 10 minutes** ([Posts](#posts)). Fix any other mistake by deleting (where a
  delete is allowed) and posting again. A member cannot delete their own `checkin` post, because it
  is the record of a check-in that cannot be undone; only the admin can.
- **Blank means blank in any whitespace.** Text is trimmed with `clean_text()`, which removes tabs,
  line breaks, no-break and other Unicode spaces and zero-width characters from both ends (plain
  `btrim` removes only spaces). A post, comment or display name made only of those is rejected.

## Who can do what

Row level security is on for every table, and `anon` and `authenticated` start with no privileges;
each one below is granted on purpose. "Member" means a row in `memberships`; "Admin" means a row in
`app_admins`.

| Table / object                       | Visitor (`anon`) | Signed in, not a member                  | Member                                                                                                                             | Admin (Ghost)                                                                                                           |
| ------------------------------------ | ---------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------- |
| `profiles`                           | nothing          | read own; edit own name                  | read members' profiles; edit own name                                                                                              | read all; edit own name                                                                                                 |
| `app_admins`                         | nothing          | nothing                                  | nothing                                                                                                                            | nothing (call `is_admin()`)                                                                                             |
| `memberships`                        | nothing          | nothing (no row)                         | read                                                                                                                               | read                                                                                                                    |
| `membership_proposals`               | nothing          | nothing                                  | read (no direct writes)                                                                                                            | read (no direct writes)                                                                                                 |
| `proposal_votes`                     | nothing          | nothing                                  | nothing: individual votes are secret; only counts and own vote, via `membership_proposal_list()`                                   | nothing: only counts, via `membership_proposal_list()`                                                                  |
| `posts`                              | nothing          | nothing                                  | read; insert own `update` / `showing_off`; change own text for 10 minutes; delete own, except `checkin` posts                      | read; delete any (including `checkin` and `recap` posts)                                                                |
| `daily_checkins`                     | nothing          | nothing                                  | read; insert own, today only and until 23:55 IST                                                                                   | read                                                                                                                    |
| `body_checkins`                      | nothing          | nothing                                  | read and insert own only, this week only                                                                                           | nothing (not even the Ghost reads body metrics)                                                                         |
| `poll_options`, `poll_votes`         | nothing          | nothing                                  | read (writes only through `create_poll` and `vote_in_poll`)                                                                        | read                                                                                                                    |
| `reactions`                          | nothing          | nothing                                  | read; insert and delete own                                                                                                        | read                                                                                                                    |
| `comments`                           | nothing          | nothing                                  | read; insert own; delete own                                                                                                       | read; delete any                                                                                                        |
| `post-photos`                        | nothing          | nothing                                  | read all; upload `<own id>/<uuid>.<ext>`; delete own                                                                               | read all; delete any                                                                                                    |
| `admin_actions`                      | nothing          | nothing                                  | nothing                                                                                                                            | read (written only by the admin functions)                                                                              |
| `member_goals`                       | nothing          | nothing                                  | read members' habit goals and own weight goal; insert, change and delete own                                                       | read habit goals only (never a weight goal)                                                                             |
| `progress_photos`, `progress-photos` | nothing          | nothing                                  | own rows and files only: read, add this week's, delete                                                                             | nothing (not even the Ghost sees progress photos)                                                                       |
| Functions                            | `keep_alive()`   | `is_member()`, `is_admin()`, the helpers | the same, plus `waiting_accounts`, `membership_proposal_list`, `propose_member`, `vote_on_proposal`, `create_poll`, `vote_in_poll` | the same, except `propose_member` and `vote_on_proposal` (they raise), plus `admin_admit_member`, `admin_remove_member` |

Details worth knowing:

- Writes need membership. A removed member keeps their old posts (members still see them) but can no
  longer write or delete.
- The admin cannot insert posts, check-ins, comments or reactions, because it is not a member.
- A client cannot choose `id` or `created_at` on check-ins (column-level privileges), and cannot set
  `checkin_id` on a post.
- `memberships.admitted_by` holds the user id of the member who proposed the candidate, or of the admin
  who admitted them directly. Members can read it as an opaque id; the admin's profile is hidden from
  members.
- Individual votes are secret ([D-35](decisions.md#d-35-membership-by-proposal-and-vote)).
  `proposal_votes` has no client privilege and no policy; only the `security definer` functions read it,
  and they return counts and the caller's own vote.
- Deleting a post deletes its comments and reactions. It does **not** delete the photo file in storage
  yet; the code that removes a post will also have to remove its photo.

### Functions

| Function                                       | Who can call it       | Does                                                                                                                                                                                                           |
| ---------------------------------------------- | --------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ist_today()`                                  | signed in             | Today's date in `Asia/Kolkata`.                                                                                                                                                                                |
| `clean_text(t text)`                           | signed in             | Trims whitespace, Unicode spaces and zero-width characters from both ends of `t`.                                                                                                                              |
| `week_start(d date)`                           | signed in             | The Monday of the week that contains `d`.                                                                                                                                                                      |
| `is_member()`, `is_admin()`                    | signed in             | Whether the caller is a member or an admin. `security definer`, empty `search_path`.                                                                                                                           |
| `admin_admit_member(target uuid)`              | signed in, admin only | Adds `target` to `memberships` (harmless if they are already in). Raises for non-admins.                                                                                                                       |
| `admin_remove_member(target uuid)`             | signed in, admin only | Removes `target` from `memberships`.                                                                                                                                                                           |
| `waiting_account_ids()`                        | no client             | **The one waiting-list rule:** accounts with a confirmed email, no membership and no admin row. Returns ids only. Every function below calls it.                                                               |
| `waiting_accounts()`                           | member or admin       | The waiting accounts by name: `id`, `display_name`, `created_at`, `has_pending_proposal`. Unconfirmed emails never appear. No emails.                                                                          |
| `ghost_member_overview()`                      | admin only            | Per member: last post, last check-in day, check-ins in the last 14 days, notifications on, phone push set up (booleans only). No body data.                                                                    |
| `ghost_missed_report_weeks()`                  | admin only            | Mondays of finished weeks (up to 12 back, from the first check-in) that have no weekly report.                                                                                                                 |
| `admin_publish_missed_report(week)`            | admin only            | Publishes one finished week through `publish_weekly_report` (idempotent) and logs it. Returns whether it was newly stored.                                                                                     |
| `is_photo_path(path, owner)`                   | signed in             | Whether `path` is exactly `<owner>/<uuid>.<webp\|jpg\|png>`.                                                                                                                                                   |
| `log_admin_action(action, target)`             | no client             | Writes one `admin_actions` line for the caller. Called by the admin functions only.                                                                                                                            |
| `propose_member(candidate uuid)`               | member only           | Opens a proposal for a waiting account and returns its id. Raises for the Ghost, for a member or admin as candidate, and for a second pending proposal.                                                        |
| `vote_on_proposal(proposal uuid, yes boolean)` | member only           | Records or changes the caller's vote on a pending proposal, then decides it (rule below). Returns the status. Raises once the proposal is decided.                                                             |
| `membership_proposal_list()`                   | member or admin       | Pending proposals, then the last 10 decided: candidate and proposer names, status, yes and no counts, `yes_needed`, the caller's own vote. No emails.                                                          |
| `own_report_weeks(p_limit int default 52)`     | member only           | The caller's own line from each published weekly report, newest first (1 to 104 weeks): week, sleep, workout and steps days, targets hit, streak. No other member's line.                                      |
| `my_received_ratings(p_limit int default 200)` | member only           | The Showing off ratings the caller received, one row per post: when it was posted, how many members rated it and the average of each category. No rater is named and nothing about anyone else's post.         |
| `export_my_data()`                             | member only           | One JSON document of the caller's own rows: name, posts, check-ins, body entries, ratings received (rater by display name), goal and the weeks that have a progress photo. No email, nothing of anyone else's. |
| `keep_alive()`                                 | everyone, no session  | Returns the current time. For the keep-alive workflow; exposes no data.                                                                                                                                        |

Home reads three more, all `security definer` with an empty `search_path`, granted to `authenticated`
only, and each refusing anyone who is neither a member nor the Ghost (migration
`20261226132000_home_functions.sql`):

| Function                  | Returns                                                                                                                                                                                                                                                                                                              |
| ------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `checked_in_today()`      | One row per member (not the Ghost): `user_id`, `display_name`, `checked_in` (whether they saved today's IST check-in). A name and a yes or no; no sleep, workout or steps.                                                                                                                                           |
| `weekly_live_standings()` | One row per member for the IST week so far: names, sleep, workout and steps day counts, targets hit and score, from `weekly_metrics_for(week_start(ist_today()))`, the report's own counting. No body data. Same read rule as `weekly_reports`.                                                                      |
| `home_counts()`           | One row with the four numbers Home shows: `waiting_count` (from `waiting_accounts()`, so it follows that function's rule), `open_vote_count` and `pending_rating_count` (members only, from `membership_proposal_list()` and `pending_ratings(50)`), and `unread_count`. The Ghost gets the waiting count and zeros. |

The other functions (`handle_new_user`, `prevent_admin_member`, `create_checkin_post`, `close_proposals_on_admission`) are trigger
functions and have no client privileges.

### Profiles and the display name

`handle_new_user()` creates the profile when an auth user is created. It uses the trimmed
`display_name` from the sign-up metadata when that is a non-blank string, and otherwise the literal
"Member". It also cuts the name to 40 characters, so an over-long value can never make sign-up fail.

The trigger only fires for accounts created after the migration. Accounts that already exist in
`auth.users` when the migration is applied (for example the owner's test accounts) get their profile
from a backfill statement in the same migration, right after the trigger. It applies the same name
rule, skips any account that already has a profile, and does not depend on the trigger. Memberships,
check-ins, and the Ghost admitting a member all need a profile, so this matters for those accounts.

This differs on purpose from `toAuthUser` in `src/features/auth/services/supabase-auth-service.ts`,
which falls back to the email's local part. That in-memory fallback is shown only to the signed-in
user themselves, while a profile is visible to every member, so the database never puts any part of
an email in it.

## Posts

Posts have five kinds. Clients insert only `update` and `showing_off` directly; `checkin` posts come from the
check-in trigger, `poll` posts from `create_poll()` and `recap` posts from the weekly trigger, so none of
those can be forged.

- **`posts_kind_fields_check`** (last redefined in `20261226121000_post_kind_rules.sql`) says what each
  kind must hold: an `update` has a category and text or a photo; `showing_off` has a category and a photo;
  a `checkin` has a check-in and a non-empty body ([D-42](decisions.md#d-42-the-check-in-post-says-what-was-logged-with-a-wins-and-losses-line));
  a `poll` has text (the question) and no photo; a `recap` has a week and awards and no author.
- **`author_id` is empty for a recap only.** It belongs to the group, so nobody is credited and nobody is notified of their own post.
- **The edit window** (`20261226122000_post_edit_window.sql`, [D-57](decisions.md#d-57-post-text-can-be-edited-for-10-minutes-reverses-d-34-for-posts-only)).
  Clients have an update privilege on `body` only. Policy `posts_update_own` lets the author, a current
  member, change an `update`, `showing_off` or `poll` post that is under 10 minutes old. Trigger
  `guard_post_edit` refuses any other column, checks the window again, and sets `edited_at`; the owner and
  the service role, working in SQL, are not held to it. The Ghost has no update policy.
- **Paging** (`20261226125000_feed_paging_and_indexes.sql`, [D-60](decisions.md#d-60-the-feed-reads-one-page-in-one-request-pages-by-cursor-and-can-be-filtered)).
  `posts_feed_idx (created_at desc, id desc)` serves "older than the last post seen" and replaces the single-column
  index. The same migration adds `notifications_recipient_unread_idx` (the unread count, mark all read) and an
  index on the notification actor.
- **Photo removal** is queued by the `posts_queue_photo_removal` trigger ([Photo cleanup](#photo-cleanup)); the app does not remove files itself.

## Polls

Migration `20261226123000_polls.sql` ([D-58](decisions.md#d-58-polls)). A poll is a post of kind `poll`
whose text is the question, with `poll_options` and `poll_votes`. Clients can read both tables but write
neither.

- **`create_poll(p_question, p_options)`:** member only. Question 1 to 200 characters; two to four options of
  1 to 60 characters, no two the same ignoring case. Makes the post and its options in one call.
- **`vote_in_poll(p_option)`:** member only. One vote per member per poll (the primary key), changed by
  voting again. The vote names both its option and its poll, so an option can only be voted on in its own poll.
- Votes show names; there is no secret ballot. The Ghost can read them and cannot vote.

## Weekly recap posts

Migration `20261226124000_weekly_recap.sql` ([D-59](decisions.md#d-59-the-weekly-recap-card)). A trigger on
`weekly_reports` calls `create_weekly_recap()`, which writes one `recap` post per week (a unique partial index on
`recap_week`) with the awards from `weekly_awards()`. `publish_weekly_report()` and its schedule are untouched.
Awards: Most consistent, Streak keeper, Most-hyped post, Sleep champion and the roast, Couch MVP. They use
check-in days, the stored streak, sleep nights, reactions and steps days, never body metrics or appearance
ratings. Everyone on the best value shares an award; an award is left out when its best value is below the
minimum (1, or 2 weeks for the streak) or when the winners would be every member. Winners are stored by display name.
`recap_week` is a plain date, not a foreign key, so the one-year purge of old reports does not depend on it.

## Peer ratings (`post_ratings`)

Migration `20261215190000_peer_ratings.sql`. Members rate Showing Off posts in three categories (Face & Skin, Hair, Presentation), each from 1 to 5. Individual ratings are readable only through functions, and every rating is attributed by name.

- **Table `post_ratings`:** one row per post and rater, with the three scores. RLS is on and there are no policies; clients have no table privileges at all.
- **Trigger guard:** rejects a rating on a post that is not Showing Off, a rating by the post's author, and a rating by a non-member. This holds for inserts and updates.
- **`rate_post(post, face_skin, hair, presentation)`:** member only; upserts the caller's own rating. Raters may change their rating at any time (judgement call).
- **`post_ratings_for(post_ids)`:** member or admin; one row per post with counts, category and overall averages, the caller's own scores, and the attributed rater list. Former members' ratings are not counted or shown.
- **`pending_ratings(limit)`:** member only; up to 50 Showing Off posts the caller has not rated and did not write, newest first.

Every function is security definer with an empty `search_path`, and is revoked from `public` and `anon`.

## Storage: `post-photos`

A **private** bucket with a 5 MB file limit and the types `image/jpeg`, `image/png` and `image/webp`.
The app uploads a smaller copy: the browser resizes it to at most 1600 px on the longest side and
re-encodes it as WebP (or JPEG), so the stored file is usually well under 5 MB. A picked photo of up to
25 MB is accepted; if the shrunk copy is still over 5 MB, the upload is refused with a safe message.
Objects are named `<user id>/<uuid>.<webp|jpg|png>` and nothing else (the upload policy refuses any
other shape; see [D-48](decisions.md#d-48-one-strict-photo-path-everywhere)). Members read every object in it and upload under their own
folder; the owner of a folder deletes their own objects and an admin deletes any. There is no update
policy, so a photo cannot be replaced in place (upload a new one). The size and type limits are
enforced by the Storage service, not by Postgres, so the tests below do not cover them. Photos are
private: show them with signed URLs created by a signed-in member.

## Applying the migration (the owner does this)

The agent that wrote the migration never runs it against the hosted project. The owner applied the
core schema migration (PR #11, plus the profile backfill in PR #12) to the hosted project on
15 Dec 2026, and the post-apply checks below all matched. Future migrations are applied the same way, with the commands below. There are two ways; **pick one and stick with it**. The SQL editor does
not record anything in the migration history, so if you apply this file there and later run
`db push --remote`, the CLI will think the migration is pending and try to apply it again (and fail,
because it is not idempotent).

1. **Supabase CLI** (project-local, through the wrapper; never a bare `supabase`):

   ```sh
   npm run supabase -- login
   npm run supabase -- link --project-ref <project-ref>
   npm run supabase -- db push --remote --dry-run   # lists what would be applied, changes nothing
   npm run supabase -- db push --remote
   ```

   **`--remote` is required.** Without it the CLI targets the local Docker stack, which this project
   does not use, so the command fails with "Make sure Docker is running". Add `--remote` to every
   command that talks to the hosted project (`db push`, `db query`, `migration list`).

   `db push --remote` asks for the project's **database password** (the one set when the project was
   created, not an API key). `link` stores the project reference under `supabase/.temp/`, which is
   git-ignored. Do not commit or paste the project reference, the password or any token into this
   repository.

2. **SQL editor**: open the Supabase dashboard, **SQL Editor**, paste the contents of
   `supabase/migrations/20261215120000_core_schema.sql` and run it once. Then do the same with
   `supabase/migrations/20261215150000_membership_votes.sql`. Always apply in file order: the core
   schema first, then the membership migration (it depends on the core schema). The CLI route
   (`db push --remote`) applies both in that order, skipping any already recorded.

Do not run the same migration twice (it is not idempotent). Applying it once is enough for existing
accounts: the profile backfill in the file creates a profile for every account already in
`auth.users` that has none.

### Check it worked

Run this in the SQL editor after applying both migrations (the core schema and
`20261215150000_membership_votes.sql`). Every row should read as described. The checks were run
after the 15 Dec 2026 apply of the core schema alone, when they matched with eight tables; with the
membership migration applied too they expect ten:

```sql
-- 1. All ten tables have row level security on (expect ten rows, all true).
select c.relname, c.relrowsecurity
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'public' and c.relkind = 'r'
order by c.relname;

-- 2. The visitor role can reach no table (expect false for every row).
select t.table_name, has_table_privilege('anon', format('public.%I', t.table_name), 'select') as anon_can_read
from information_schema.tables t
where t.table_schema = 'public' and t.table_type = 'BASE TABLE';

-- 3. The visitor role can execute only keep_alive (expect one row: keep_alive).
select p.proname
from pg_proc p join pg_namespace n on n.oid = p.pronamespace
where n.nspname = 'public' and has_function_privilege('anon', p.oid, 'execute');
```

`src/lib/supabase/database.types.ts` is still written by hand. Regenerating it from the real database
is optional and has not been done yet; to do it:

```sh
SUPABASE_PROJECT_ID=<project-ref> SUPABASE_ACCESS_TOKEN=<token> npm run db:types
```

## Making an account the Ghost

Sign up with the account first (so it exists in `auth.users`), then run this in the SQL editor
(it runs as the database owner, which is the only way to write `app_admins`):

```sql
insert into public.app_admins (user_id)
select id from auth.users where email = '<ghost-email>';
```

The account must not be a member; the insert fails if it is. Role changes are always made in SQL
and are never read from user metadata ([auth.md](auth.md#roles-what-must-never-come-from-user_metadata)).

## Admitting the first members

With no members yet, the Ghost admits them. Find the person's id in the dashboard under
**Authentication** > **Users**, or:

```sql
select id, email from auth.users order by created_at;
```

- **From the SQL editor** (there is no signed-in user there, so the admin function would refuse):

  ```sql
  insert into public.memberships (user_id) values ('<user-uuid>');
  ```

- **From the app, signed in as the Ghost** (the Ghost screen comes later), through the function:

  ```ts
  await supabase.rpc('admin_admit_member', { target: '<user-uuid>' })
  ```

  The SQL equivalent for a signed-in session is `select public.admin_admit_member('<user-uuid>');`.

Remove a member with `delete from public.memberships where user_id = '<user-uuid>';` in the SQL
editor, or `admin_remove_member` from the Ghost session.

## The keep-alive workflow

Free Supabase projects pause after about a week of low activity, and a paused project runs no
scheduled jobs. `.github/workflows/keep-alive.yml` calls `keep_alive()` once a day (03:17 UTC) and can
be run by hand from the **Actions** tab. Add two repository secrets under **Settings** > **Secrets
and variables** > **Actions**:

| Secret                     | Value                                                 |
| -------------------------- | ----------------------------------------------------- |
| `SUPABASE_URL`             | The project URL (`https://<project-ref>.supabase.co`) |
| `SUPABASE_PUBLISHABLE_KEY` | The same publishable key the app uses                 |

The workflow fails with a clear message if either is missing. GitHub **disables scheduled workflows
in a repository with no activity for 60 days**; if that happens, re-enable the workflow in the
Actions tab (a push or a manual run counts as activity).

## Tests

The row level security tests run with the rest of the suite and need no Docker and no network:

```sh
npm test                           # everything
npx vitest run supabase/tests      # only the database tests
```

They use [PGlite](https://pglite.dev) (Postgres compiled to WebAssembly, version 0.6.3) with a small stand-in for the parts of Supabase the policies depend on
(`supabase/tests/supabase-shim.sql`: the `anon`, `authenticated` and `service_role` roles, an `auth`
schema with `users`, `uid()` and `role()` that read `request.jwt.claims` as Supabase does, a `storage`
schema with `buckets`, `objects` and `foldername()`, and the default privileges the production project
gives new tables). Every migration file is then loaded unchanged. Each test runs SQL as a user
with `set local role authenticated` plus `request.jwt.claims`, the way PostgREST does.

On production a new table in `public` gives the API roles no read or write access: `anon` and
`authenticated` get nothing, and `service_role` gets only truncate, references and trigger. Every
read and write needs a grant in a migration, and that includes what the Edge Functions do with the
service role key. The stand-in gives the same, so a missing grant fails a test. `asService` in the
harness runs a statement as `service_role`; `web-push-db.test.mjs` and `photo-cleanup.test.mjs` use
it to run each Edge Function's own statements. Add one when a function reads a new table.

**Covered:** the profile trigger and its fallbacks (including the "Member" fallback and Unicode trimming); the profile backfill for accounts that existed before the migration (`supabase/tests/backfill.test.mjs`: seeds `auth.users` first, then runs the migration file cut at the backfill statement; name used, "Member" fallback, existing profile untouched, no email, second run changes nothing); blank text made of tabs, no-break spaces or zero-width characters; a non-member seeing only their own profile; member
and admin reads; inserting as someone else; check-ins for today only, once a day, never edited, with a
matching post; body check-ins (join and weekly uniqueness, current week only, ranges); post kind,
category, photo and length constraints; no edits to check-ins, comments or reactions, and none to a post beyond its text in the 10-minute window; deletes
by author and admin only (a check-in post only by the admin); reactions and comments ownership and limits; admitting and removing members
(admin only, idempotent, admin never a member); `anon` getting nothing but `keep_alive`; storage path,
read and delete rules; RLS enabled on every public table; no email column in `public`; deny-by-default
privileges for new tables; cascades from `auth.users`. Membership votes (`supabase/tests/membership.test.mjs`): who can read and call what, no direct writes, proposing rules, the decision rule with one, two and three members, changing a vote while pending, nothing after the decision, the Ghost unable to propose or vote, admitting closing a pending proposal, no emails in any result. Access and security (`supabase/tests/access-security.test.mjs`, `ghost-dashboard.test.mjs`, `photo-path-guard.test.mjs`, and the body check-in cases in `rls.test.mjs`): body metrics readable by their owner only (not another member, not the Ghost, not someone who left); the waiting list, proposing and admitting all refusing an unconfirmed email, with no email in any result; the votes a proposal needs matching what admits the person; the exact photo path in the function, the posts constraint (which is `NOT VALID`) and the storage policy; the Ghost overview, the missed-report wrapper (finished weeks only, idempotent, admin only) and the admin log (what is recorded, what is not, who reads it, nobody writes it); the cleanup function refusing any queued path that is not a photo path. Several tests were checked by deliberately
breaking the migration and seeing them fail.

Feed work has its own files: `post-edit.test.mjs` (the window, who, which kinds, which columns, `edited_at`), `polls.test.mjs` (making and voting, limits, the Ghost, names, cascades), `weekly-recap.test.mjs` (awards, ties, minimums, no author, no notification, one per week, body metrics never used) and `feed-paging.test.mjs` (the cursor order and the notification indexes).

### Not covered by the tests

- **Two votes at the same moment.** The proposal row is locked in `vote_on_proposal`, but PGlite runs one connection, so only the sequential "vote after the decision fails" case is tested.
- **PostgREST, GoTrue and the Storage API.** The tests call SQL directly. The Storage service's file
  size and MIME limits, signed URLs, and what PostgREST does with column-level privileges are not
  exercised.
- **The hosted platform itself.** The shim approximates the roles, schemas and default privileges; the
  real ones may differ in details. PGlite is a different Postgres major version from the one a hosted project runs, so
  behaviour could differ in details the tests do not touch.
- **The IST day boundary.** The clock cannot be faked, so the 18:30 UTC rollover is not exercised;
  `ist_today()` is checked against `Asia/Kolkata` under several session time zones instead. The same
  goes for the 23:55 check-in cut-off: `checkin_is_open(p_at)` and `checkin_closes_at(day)` take the
  instant as an argument and are tested at 23:54:59, 23:55:00 and midnight, and the trigger is tested
  with the open check forced to true and false. **Known limit:** existing tests that insert today's
  check-in as `authenticated` would fail if the suite ran between 23:55 and midnight IST.
- **Function ownership on the hosted platform.** The trigger functions rely on being owned by the
  role that owns the tables (which bypasses RLS). In the tests that role is a superuser.
- **Performance.** Indexes exist for the foreign keys the policies and feeds use; no query plans were
  checked.

## Adding a table later

A new table in a later migration must: enable RLS; revoke from `anon` and `authenticated` (default
privileges already grant them nothing for new tables, but say so); grant exactly the columns and
operations needed; add explicit policies using `(select auth.uid())`; index foreign keys; and get
tests in `supabase/tests/`. Update the access table above and `database.types.ts`.

**Every new function** needs `revoke execute on function <name>(<args>) from public, anon,
authenticated;` followed by a grant to only the roles that need it. Postgres grants EXECUTE on new
functions to `PUBLIC` by default, and that is not controlled by the schema's default privileges, so
without the revoke a visitor could call the function. The test "holds execute on no function in
public except keep_alive" fails if one is missed (it asks whether `anon` can execute each function,
which includes `PUBLIC`).

## Access and security migrations

Five migrations from the "Access, Ghost and security" change, timestamps `20261226010000` to
`20261226010400`. Nothing in them is applied to the hosted project until the owner runs them.

| File                                    | Does                                                                                                                                                                                                                                           |
| --------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `20261226010000_body_checkins_own_only` | Replaces the `body_checkins` read policy with own rows only ([D-44](decisions.md#d-44-body-metrics-are-readable-by-their-owner-only)). Nothing else read other people's body rows.                                                             |
| `20261226010100_confirmed_waiting_list` | `waiting_account_ids()` and the three functions that use it. Closes open proposals for accounts that are not waiting by this rule ([D-45](decisions.md#d-45-only-confirmed-emails-can-wait-or-be-admitted)).                                   |
| `20261226010200_ghost_dashboard`        | `admin_actions`, `ghost_member_overview()`, `ghost_missed_report_weeks()`, `admin_publish_missed_report()` and the logging in the admin functions and a post-delete trigger ([D-46](decisions.md#d-46-the-ghost-dashboard-and-the-admin-log)). |
| `20261226010300_strict_photo_path`      | `is_photo_path()`, the `NOT VALID` posts constraint and the storage upload policy ([D-48](decisions.md#d-48-one-strict-photo-path-everywhere)).                                                                                                |
| `20261226010400_proposal_votes_needed`  | Adds `yes_needed` to `membership_proposal_list()` so the screen can say "3 needed" from the database rule ([D-47](decisions.md#d-47-confirm-before-propose-and-admit-and-show-the-votes-needed)).                                              |

**The waiting-list rule lives in one place.** `public.waiting_account_ids()` returns the ids of accounts
with `auth.users.email_confirmed_at is not null`, a profile, no membership and no admin row. It
is `security definer`, returns ids only (never the email) and no client may call it. `waiting_accounts()`,
`propose_member()` and `admin_admit_member()` all read it, and any other function that counts or lists
waiting people must too, so the rules cannot drift apart. Accounts that existed before the migration
and never confirmed (possible only if confirmation was off) drop off the list until they confirm.

**The posts photo-path constraint is `NOT VALID`.** It is enforced for every new post but not checked
against rows that already exist, because a hand-written early row might not match. Once the owner
has confirmed there are none (`select id from public.posts where photo_path is not null and not
public.is_photo_path(photo_path, author_id);` returns nothing), `alter table public.posts validate
constraint posts_photo_path_check;` makes it complete. It is optional.

**Admin log.** `admin_actions(actor_id, action, target, created_at)` records `admit`, `remove`,
`delete_post` and `publish_report`. `target` is a display-name snapshot (or `post by <name>`, or
`week of <date>`), so a line stays readable after the member or post is gone. Only the Ghost can read
it; no client can write it. A deleted Ghost account leaves its lines with no actor. The one-year
purge does not touch it (the log stays small: one line per admin action).

**Ghost dashboard.** `ghost_member_overview()` is counts, dates and two booleans per member. The
"notifications on" flag is `activity or nudges` from `notification_preferences` (a member with no row
counts as on), and "phone push" is whether a `push_subscriptions` row exists; endpoints are never
returned. A late report published by `admin_publish_missed_report()` is computed from today's members
and notifies them like any other report.

## Membership by proposal and vote

Migration `20261215150000_membership_votes.sql` ([D-35](decisions.md#d-35-membership-by-proposal-and-vote)). A member proposes a
waiting account by its display name; members vote; the Ghost can still admit and remove directly with
`admin_admit_member` and `admin_remove_member`, which are unchanged. Clients never write the two tables:
every change goes through a `security definer` function (empty `search_path`) that checks `is_member()` or
`is_admin()` itself.

- **Waiting account:** a profile with no membership that is not an admin. Members and the Ghost see only
  their names (`waiting_accounts()`); no function or table returns an email.
- **Rule** (judgement call, D-35): with `n` current members, a proposal is **approved** when `yes * 2 > n`
  (the person is admitted, `admitted_by` is the proposer) and **rejected** when `no * 2 >= n`. Only votes
  of people who are still members count. The proposal row is locked (`for update`) while deciding, so two
  votes at once cannot both admit.
- **Changing a vote** (judgement call, D-35): allowed while the proposal is pending, not after.
- A trigger on `memberships` closes a person's pending proposal when they get in by any route (the Ghost,
  SQL), so it cannot linger and block a later proposal.
- The Ghost is not a member, so it cannot propose or vote.
- **Individual votes are secret** (D-35; the owner can revisit it). `proposal_votes` has no client
  privilege and no policy, so no client can read who voted how. `membership_proposal_list()` returns
  only the yes and no counts and the caller's own vote.
- If the candidate became an admin while the proposal was open, `vote_on_proposal` closes it as
  `rejected` and returns `'rejected'` without adding a membership or raising.

## Check-in cut-off (23:55 IST)

Migration `20261226130000_checkin_cutoff.sql`. A daily check-in can be saved until 23:55 IST on its day.

- `checkin_closes_at(day)` is 23:55 IST on `day`; `checkin_is_open(at)` is whether `at` is before it on its own IST day. Both are internal (no client can call them).
- A `before insert` trigger on `daily_checkins` (`enforce_checkin_cutoff`) refuses a check-in for today from 23:55, with the error code `MR001` and the message "today's check-in closed at 11:55 PM IST". The app maps it to "Today's check-in closed at 11:55 PM." A save for another day is still refused by row level security, as before. The owner role (tests and repairs) is exempt.
- Migration `20261226131000_report_and_reminder_times.sql` moves the schedules: `checkin-reminders` to `30 17 * * *` (11 PM IST) and `publish-weekly-report` to `25 18 * * 0` (23:55 IST on Sunday), by scheduling the same job names again, inside the usual guarded block. `publish_weekly_report(p_week)` now refuses before 23:55 IST on the week's Sunday, so the snapshot holds every check-in that could be saved. [D-64](decisions.md#d-64-check-ins-close-at-1155-pm-the-reminder-moves-to-11-pm-and-the-report-waits-for-them).

## Retention: one year of history

The rule: history is not kept for more than a year. Migration `20261216100000_history_and_alerts.sql`
adds `purge_expired_history(p_today date)`, which runs every night.

- **Deletes** history dated more than one year before today (IST): posts (and their reactions,
  comments and peer ratings, by cascade), daily check-ins (and the check-in posts made from them),
  body check-ins, weekly reports, notifications, and membership proposals (and their votes).
- **Keeps** members, profiles, admins and notification preferences. Those are not history.
- **Schedule:** the `purge-expired-history` pg_cron job runs at 02:00 IST (20:30 UTC). The block is
  guarded like the other schedules: it is skipped where pg_cron is not installed, such as the PGlite
  tests.
- **Returns** how many rows of each kind it removed, so a run can be checked.
- **Clients cannot run it.** Its execute right is revoked from `public`, `anon` and `authenticated`.

**Photos** are removed by the photo cleanup below, which runs after the purge each day.

## Progress goals, photos and own reads

Migrations `20261226140000_progress_goals.sql`, `20261226141000_progress_reads.sql`,
`20261226142000_progress_photos.sql` and `20261226143000_export_my_data.sql`. Tests:
`supabase/tests/progress-goals.test.mjs`, `progress-reads.test.mjs` and `progress-photos.test.mjs`.

- **Goals.** `member_goals` has one row per person. The select policy shows a row to its owner, and
  to other members and the Ghost only when `kind <> 'weight_kg'`. Insert is for the caller's own id
  and a member only; update may change `kind`, `target` and `ends_on` only; a trigger sets `starts_on`
  to today whenever the goal changes, so its progress never counts from the old start. Check
  constraints hold the target and the one-year limit.
- **Photos.** The `progress-photos` bucket is private and its policies allow the owner's own folder
  only (the path must be `<own id>/<uuid>.<webp, jpg or png>`). `progress_photos` is the same: select, insert for the
  current week and delete for the owner, no policy for anyone else and none for the Ghost. A delete
  trigger queues the file in `photo_removals`.
- **Own reads.** `own_report_weeks`, `my_received_ratings` and `export_my_data` are `security
definer` with an empty `search_path`, member only, revoked from `public` and `anon`, and each
  reads rows by the caller's id.
- **Retention.** The nightly `purge_expired_history` also deletes progress photos older than a year
  (their files are queued by the trigger). Goals are not history and are kept.
- **Cleanup queue.** `photo_removals` has a `bucket` column (`post-photos` by default, or
  `progress-photos`). **The owner must redeploy the `cleanup-photos` function** after applying the
  migration, because it now removes each file from the bucket the row names; the old version would
  not know about progress photos.

## Photo cleanup

Removing a file is a Storage API call, which the database cannot make. So the photo files of deleted
posts are handled in two steps.

1. **Queue (database).** Migration `20261216120000_photo_cleanup.sql` adds the table
   `photo_removals(path)`. An after-delete trigger on `posts` writes each deleted post's `photo_path`
   into it. Every way a post goes is covered: a member deletes it, the Ghost deletes it, the nightly
   purge removes it, or its author's account is deleted (the posts cascade). Nobody can read or write
   the table through the API; only the service role can.
2. **Remove (Edge Function).** `supabase/functions/cleanup-photos` runs once a day. It removes the
   queued files from the bucket each row names (`post-photos`, then `progress-photos`), then forgets their queue rows. Both buckets get the same path check: a queued path that is not `<uuid>/<uuid>.<webp|jpg|png>` (or contains `..`) is never sent to Storage: it is forgotten at once and counted as `refused` in the answer, never logged. It works in batches of 500, removed in groups of 100, oldest first. A file that cannot be removed stays queued and is tried again the next day. A missing file is
   not an error.

**Schedule:** `.github/workflows/photo-cleanup.yml` calls the function every day at 03:47 UTC (09:17
IST). The call carries the shared secret in the `x-cleanup-secret` header. The function refuses every
call when no secret is set, and compares the secret in constant time. It is deployed with
`--no-verify-jwt`, because the workflow has no user session.

**Free plan:** Supabase Edge Functions are included in the free plan (500,000 invocations a month).
One call a day is far below that.

**Setup (owner, once):**

```sh
npm run supabase -- db push --remote --dry-run            # lists the queue migration, changes nothing
npm run supabase -- db push --remote                      # applies it
npm run supabase -- secrets set CLEANUP_SECRET=<a long random value> --remote
npm run supabase -- functions deploy cleanup-photos --no-verify-jwt --remote
```

`--remote` (with no value) targets the project the CLI is linked to, the one set by
`npm run supabase -- link --project-ref <project-ref>`. Use `--remote=<project-ref>` to name another.

Then add the same value as the GitHub repository secret `CLEANUP_SECRET` (and `SUPABASE_URL`, which
the keep-alive workflow already uses). Run the workflow once by hand (`workflow_dispatch`) and check
that it answers `{"removed":...,"refused":...}`.

**Not covered:** photos of posts deleted before this migration was applied were never queued, so no
one removes them. The bucket can hold those orphans. Finding them means comparing the bucket with the
`posts` table once, which is a separate, one-off job.

**Checking it:** as the owner, in the SQL editor, `select count(*) from public.photo_removals;` should
fall back to zero after a run. Anything left is queued for the next day.

**What the rule changes:** a streak can only count back to the oldest week still kept, so a run
longer than a year restarts its count at the oldest kept week. No score or target changes.

**Checking it:** as the owner, in the SQL editor:

```sql
select cron.job.jobname, cron.job.schedule from cron.job where jobname = 'purge-expired-history';
select public.purge_expired_history();  -- runs it now, returns the counts
```

The purge can be run by hand at any time; running it twice changes nothing the second time.

## Web push (phone notifications)

Members can turn on phone notifications in the notification settings (opened from the bell). The design is in
[D-38](decisions.md#d-38-phone-notifications-by-web-push-a-database-trigger-and-an-edge-function) and
the behaviour in [features/notifications.md](features/notifications.md#phone-notifications-web-push).

**What is in the repository (no owner step needed to read it):**

- Migration `20261216130000_web_push.sql`: the `push_subscriptions` table (no client can read it), the
  `save_push_subscription` and `remove_push_subscription` functions, and the `notifications_push` trigger
  that calls `send-push` through `pg_net`.
- `supabase/functions/send-push/`: the Edge Function. It sends the push and removes any subscription the
  push service reports as gone.
- `supabase/functions/_shared/secret.ts`: the constant-time shared-secret check, used by this function and
  by `cleanup-photos`.
- `public/push-sw.js`: the `push` and `notificationclick` handlers, added to the worker by
  `importScripts` in `vite.config.ts`.

**Added on 26 Dec 2026 (the notifications PR).** All four migrations are new files; `send-push` must be
deployed again for the batching, tags, addresses and the host rule to take effect.

- `20261226110000_push_hardening.sql`: deletes any subscription whose host is not Apple, Google, Mozilla
  or Microsoft push and adds a check constraint (`push_subscriptions_endpoint_host_check`) so only those
  hosts are stored. Replaces the per-row trigger with a statement-level one (`notifications_push`, a
  transition table) that sends **one** `pg_net` request per statement, with `{"notification_ids": [...]}`
  in chunks of 100 and the same 30 second wait, Vault lookup and secret header. `send-push` still accepts
  the old single `notification_id`.
- `20261226111000_thread_notifications.sql`: the new kinds (`thread_reply`, `mention`, `streak_risk`,
  `comeback`, `poke`), `comments.mention_ids` with its validation trigger, and the comment trigger that
  writes `comment`, `thread_reply` and `mention` rows and merges unread repeats.
- `20261226112000_abuse_limits.sql`: the 20-per-10-minutes limit on posts and comments (`RL429`) and the
  10-photo-posts-per-IST-day limit (`RL430`).
- `20261226113000_nudges_and_pokes.sql`: `send_streak_risk_nudges`, `send_comeback_nudges`, the `pokes`
  table, `poke(target)` and `poke_targets()`, and two `pg_cron` jobs (`streak-risk-nudges` at `30 13 * * 5,6`
  UTC, `comeback-nudges` at `30 5 * * *` UTC), guarded like the others.
- The Edge Functions import `@supabase/supabase-js` at exactly the app's version (2.120.0); a test fails
  if they drift. `database.types.ts` was edited by hand: run `npm run db:types` after the migrations are
  applied.

**Owner setup (once, not run by the agent).** Until these steps are done, the trigger does nothing and
notifications stay in the bell, which is the designed fallback.

1. Generate a key pair once: `npx web-push generate-vapid-keys`. Keep the **private** key for step 3 and
   never commit it. The public key goes in steps 3 and 5.
2. Apply the migration, dry run first, then for real, as in [Applying the migration](#applying-the-migration-the-owner-does-this):

   ```sh
   npm run supabase -- db push --remote --dry-run   # lists the web push migration, changes nothing
   npm run supabase -- db push --remote
   npm run db:types                                 # regenerates database.types.ts (it was hand-edited)
   ```

3. In the SQL editor, store the two values the trigger reads from Vault. Use the same long random value
   for `push_secret` and for `PUSH_SECRET` in step 4:

   ```sql
   select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/send-push', 'push_function_url');
   select vault.create_secret('<a long random value>', 'push_secret');
   ```

4. Set the function's secrets. `VAPID_PRIVATE_KEY` should already be set; check it with
   `npm run supabase -- secrets list`. The subject is a `mailto:` address or an `https://` URL that
   identifies you to the push services:

   ```sh
   npm run supabase -- secrets set PUSH_SECRET=<the same value as push_secret> \
     VAPID_PUBLIC_KEY=<the public key> VAPID_SUBJECT=mailto:you@example.com --remote
   ```

5. Deploy the function. It must be deployed with `--no-verify-jwt`, because the database trigger calls it
   with the shared secret, not a user session:

   ```sh
   npm run supabase -- functions deploy send-push --no-verify-jwt --remote
   ```

6. Set `VITE_VAPID_PUBLIC_KEY` (the public key only) in Cloudflare, for production and previews, and
   rebuild. The same value goes in `.env.local` for local work. [deployment.md](deployment.md) lists the
   variables.

**Checking it:** on an iPhone, add The Mirror to the Home Screen, open it from there, and turn on phone
notifications. Then have another member react to one of your posts. The push should arrive within a few
seconds. Each run's counts are kept by `pg_net`. In the SQL editor, `select status_code, content from
net._http_response order by id desc limit 5;` shows recent runs as `{"sent":1,"removed":0,"failed":0}`.
A `401` in `net._http_response` means the `push_secret` in Vault and the function's `PUSH_SECRET` do not match
(they must be the same value). Fix it by choosing one new value and setting it in both places: `select vault.update_secret(
(select id from vault.secrets where name = 'push_secret'), '<the new value>');` in the SQL editor, then
`npm run supabase -- secrets set PUSH_SECRET=<the same value> --remote`, then redeploy the function as in step 5.
A failed push is logged in the function's logs as `push rejected` with its status code. A device that was
reset or removed is counted as `removed` and forgotten, which is expected.
A `500` with `{"error":"send_failed"}` means the function itself failed; its logs have a `send-push failed`
line with the reason. Until 28 Dec 2026 that reason was `permission denied for table notifications`: the
function had no grant to read the notifications, so no push was ever sent. Migration
`20261228100000_push_reads_notifications.sql` grants it (read only).

Every run also logs one line in the function's logs: `send-push {"sent":1,"removed":0,"failed":0,"ms":1234}`
(counts and time only). A run with no such line did not reach the function. A `net._http_response` row with
`timed_out` true and no status means the trigger stopped waiting. The trigger now waits 30 seconds
(migration `20261225000000_push_timeout.sql`, [D-43](decisions.md#d-43-phone-push-waits-30-seconds-and-every-run-is-logged)).

**Tests:** `supabase/tests/web-push-db.test.mjs` (the table, the functions, the trigger's guards, and the
function's own reads as the service role, PGlite),
`web-push-crypto.test.mjs` (the encryption and the VAPID token, checked with WebCrypto in Node), and
`web-push-message.test.mjs` (the kinds match the database, the app and the phone messages).

## Not verified

The core schema migration was applied to the hosted project on 15 Dec 2026 and the post-apply checks
matched. These are still unverified:

- **The Ghost account and the first admitted members.** Neither has been set up yet, so
  [making an account the Ghost](#making-an-account-the-ghost) and
  [admitting members](#admitting-the-first-members) have not been run.
- **Anything through PostgREST, GoTrue or the Storage API.** The sign-up trigger has not been
  confirmed with a real sign-up, and no policy has been exercised as a real signed-in user.
- **The keep-alive workflow.** The repository secrets are not confirmed to be set and working, so a run
  against the hosted project has not been confirmed.
- **The tests against real Postgres.** The PGlite and shim tests have not been run against a real
  Postgres, GoTrue or the hosted project.
- **Web push on a real phone.** The encryption and the VAPID token were checked against independent
  implementations (`http_ece` and Node's crypto), not against a push service. No phone has received a
  push yet. The trigger does run on the hosted project and reaches the function; until
  `20261228100000_push_reads_notifications.sql` is applied the function fails before it sends.
- **The membership migration.** It is not applied to the hosted project yet (the owner applies it, see
  [applying the migration](#applying-the-migration-the-owner-does-this)), and the functions have been run only on PGlite.
- **Generated types.** `database.types.ts` is still hand-written and has not been compared with the
  output of `npm run db:types`.

The next thing to do is the manual check: sign up, confirm a profile row appears with the right name,
make the Ghost, admit the account, and read the group as a member.
