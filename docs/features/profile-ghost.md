# Profile and the Ghost console

This page describes the profile page (`/profile`) and the Ghost's console (`/ghost`) as they are
built. The database rules these screens rely on are in [database.md](../database.md), and the route
guards are in [auth.md](../auth.md).

## Profile (`/profile`)

For any member, the page shows:

- **Identity.** A hero with the avatar, the display name, "Member since {month year}" (from `memberships.joined_at`) and "Part of the circle.", and an **Edit profile** button that opens the name form in a sheet.
- **Display name.** An editable field. A name is 1 to 40 characters after trimming. Spaces, tabs,
  line breaks and invisible marks at either end are trimmed, the same way the database trims them,
  and characters are counted the way Postgres counts them. An empty name is refused in the form. A
  name the database rejects shows a clear message, and any other failure shows generic copy.
- **Invite.** "Invite someone good." with a **Start an invite** button. Invitations still follow group approval: they sign up, and the circle votes (see the membership feature).
- **My goal and Goals in the circle (members only).** One personal goal with its progress, and the habit goals other members have set, as sentences. A weight goal is private to its owner and says so. Not shown to the Ghost. See [progress.md](progress.md#goals-n8).
- **Export my data (members only).** Downloads your own data as one JSON file, and your daily check-ins as a CSV. No email address is in the file. See [progress.md](progress.md#export-my-data-n11).
- **Account.** The membership status, a calm **Sign out** (the existing `SignOutButton`, which ends the session on this device) and the line "Your email and private account details are never shown to the group."

The page is intentionally short. It has **no** notification preferences (they moved behind the bell, see [notifications.md](notifications.md)), no roast settings (the owner removed roast frequency), no "visible to the circle" dashboard, no body-metric visibility panel and no other settings panels. The circle (people at the door and open votes) is no longer a card on Home: a one-line notice appears there only when something needs the viewer, and "Review" opens the circle in a sheet.

What it reads and writes:

| Action        | Table or call                                             | Who                  |
| ------------- | --------------------------------------------------------- | -------------------- |
| Read the name | `profiles` (`id`, `display_name`), filtered to the caller | the signed-in person |
| Save the name | `update profiles set display_name` on the caller's row    | the signed-in person |

The database allows each person to read and update only their own profile, and only the display
name. Email is not read, and no screen shows it.

Not built:

- OS push notifications and email (the owner's decisions: push later, email never). See [notifications.md](notifications.md).
- The Home greeting still uses the name given at sign-up (it comes from the sign-in account). A
  changed display name appears on the profile and in group lists, but not in that greeting.

## The Ghost console (`/ghost`)

The Ghost is an admin account. Its navigation is **Home · Members · Profile** (Members is this console;
Progress and Update are for members and are not listed for the Ghost). The route sits behind
`RequireAdmin`, which shows everyone else an empty page, and has no tab title for the same reason.
The console also renders nothing for anyone who is not the Ghost. The page is titled **Members and
accounts** and has these cards, in this order:

- **How everyone is doing.** Per member (`ghost_member_overview()`): last post, last check-in day,
  check-in days in the last 14 (`9/14`), whether notifications are on, and whether phone push is set
  up. Counts, dates and two flags only: never body metrics, an endpoint or an email.
- **Missed weekly reports.** Finished weeks with no report (`ghost_missed_report_weeks()`), each with
  **Publish missed report**, which asks first ("Members are notified"), then calls
  `admin_publish_missed_report(week)`. Publishing a week that already has a report does nothing.
- **What the Ghost has done** (last card). The admin log: admitted, removed, deleted a post,
  published a report, with who and when.
- **Members.** Each member's display name, the date they joined (`memberships.joined_at`), and who
  admitted them if that is recorded. **Remove** asks for confirmation first ("Remove {name}? They
  will lose access to the group until they are admitted again."), then calls
  `admin_remove_member`.
- **Waiting for approval.** Each waiting account's display name and sign-up time. **Admit** asks
  for confirmation first ("Admit {name}? They will see the group's posts and check-ins."), then calls
  `admin_admit_member`. Admitting gives full read access to the group, so it is confirmed like the
  other changes.
- **Recent posts.** The 20 most recent posts: the author's display name, the kind (Update,
  Showing off or Check-in), the time, and a two-line snippet of the text or a 48px thumbnail of the
  photo (a signed link, one request for the page). **Delete** asks for confirmation, then deletes the
  post row and the stored photo, and the database logs it.

What it reads and writes:

| Action        | Table or call                                                | Who                    |
| ------------- | ------------------------------------------------------------ | ---------------------- |
| Members       | `memberships`, with display names of the member and admitter | the Ghost (admin read) |
| Waiting       | `waiting_accounts()`                                         | the Ghost              |
| Recent posts  | `posts`, with the author's display name                      | the Ghost (admin read) |
| Admit         | `admin_admit_member(target)`                                 | the Ghost              |
| Remove        | `admin_remove_member(target)`                                | the Ghost              |
| Delete a post | delete on `posts` (admin policy)                             | the Ghost              |
| Overview      | `ghost_member_overview()`                                    | the Ghost              |
| Missed weeks  | `ghost_missed_report_weeks()`, `admin_publish_missed_report` | the Ghost              |
| Action log    | `admin_actions`                                              | the Ghost (admin read) |

After any admit, remove or delete, every list is read again. Failures show the console's own copy,
never the server's text. The database refuses an admission of the Ghost itself, and the console
shows that refusal as generic copy.

Not built:

- No editing of posts or accounts.
- The Ghost reads but does not react, comment, rate, vote or poke: in the feed its reaction buttons
  are disabled with a "Read-only" note, and Showing Off posts say "See ratings" instead of "Review".
- Membership votes and proposals stay on Home ([database.md](../database.md) covers them).

## Tests

- `src/features/profile/`: the display-name rules, the Supabase mapping (including the database's
  rejection and rows that do not match), and the page (save, empty and over-long names, rejection
  copy, the preference switches and their saved state, privacy line, sign-out, no email on the page).
- `src/features/ghost/`: the Supabase mapping (no email is selected, a database refusal of an
  admission becomes safe copy), and the console (lists, confirmation before Remove, Admit and Delete,
  refreshed lists, safe error text, no email, nothing shown to a non-admin).
- Fake services live in `src/test/fake-profile-service.ts` and `src/test/fake-ghost-service.ts`.
