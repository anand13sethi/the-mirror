# Peer ratings

Members rate other members' **Showing Off** posts in three categories, and the group sees every
rating by name. The schema and its row level security are in [database.md](../database.md); the
layers and the dependency rule are in [architecture.md](../architecture.md). The posts being rated
are described in [feed.md](feed.md).

## What exists

- **Rating panel** (`src/features/ratings/components/RatingPanel.tsx`), shown in the post sheet of each Showing Off
  post (and so on `/post/:id`). Only Showing Off posts have one; Update and check-in posts do not.
  - Three categories, **Face & Skin**, **Hair** and **Presentation**. Each is scored from 1 to 5 with
    five buttons (each at least 44 pixels). A **Save rating** button saves all three together, and
    stays off until all three are chosen.
  - The averages out of 5 for each category, and the **overall**: the mean of the three category
    averages.
  - "x of y members rated this", where y is the current members (the Ghost is not a member, so it is
    not counted).
  - The attributed list: **Rated by NAME: 4 / 3 / 5**, in the order Face & Skin, Hair, Presentation.
  - The disclaimer: "Scores are subjective impressions, not objective measurements."
- **Waiting for your rating** (`PendingRatings`), at the top of the feed for members: a line saying how
  many Showing Off posts the member has not rated and did not write (from `home_counts()`, capped at
  50), with **Review**, which opens a sheet of the five newest, read only then. It is hidden when
  nothing is waiting.
- **Views by role**
  - A **member** who is not the author sees the controls.
  - The **author** sees the averages and the list, and the note "You can't rate your own post". There
    are no controls.
  - The **Ghost** sees everything read only, with the note "Only members can rate. You can read the
    ratings here."

## What the database enforces

The rules hold whoever calls, including a direct write. Migration `20261215190000_peer_ratings.sql`.

| Rule                                                                 | Enforced by                                                    |
| -------------------------------------------------------------------- | -------------------------------------------------------------- |
| Only Showing Off posts are rated                                     | Trigger `post_ratings_guard` (before insert or update)         |
| Nobody rates their own post                                          | The same trigger                                               |
| Only a current member rates                                          | The same trigger, and `rate_post` checks `is_member()` first   |
| Each score is a whole number from 1 to 5                             | `rate_post` checks the range; the table has a check on each    |
| One rating per member per post; a second save changes it, no new row | Primary key `(post_id, rater_id)` and an upsert in `rate_post` |
| Clients cannot write or read the table directly                      | No client privilege and no policy on `post_ratings`            |
| Visitors can call nothing                                            | Every function is revoked from `public` and `anon`             |

The functions, all `security definer` with an empty `search_path`:

- `rate_post(p_post, p_face_skin, p_hair, p_presentation)` gives or changes the caller's own rating.
  Members only.
- `post_ratings_for(p_post_ids uuid[])` returns one row per Showing Off post in the list: the counts,
  the averages, the overall, the caller's own scores, and the raters. Members and the Ghost. It never
  returns an email or a rater's id.
- `pending_ratings(p_limit int default 5)` returns the pending posts, with the author's display name
  and the time. Members only. The limit must be from 1 to 50.

## Judgement calls

These were not decided by the owner. Change them if they are wrong.

- **A rating can be changed by its rater at any time.** Saving again replaces the three scores and
  updates `updated_at`. Nothing is kept of the earlier scores.
- **The waiting list sits at the top of the feed**, for members only, and lists up to five posts.
- **Only current members count.** A former member's rating is not shown, and not counted in the
  overall, the averages, "rated" or "of y". The rows stay in the table, so they come back if the
  person rejoins.
- **The overall is rounded once.** It is the mean of the unrounded category averages, rounded to one
  decimal.
- **Posts a member is waiting to rate** include posts by people who have since left the group. The
  list does not filter them out.

## Not built yet

- **Ratings are read when a sheet opens**, not for the whole page: the feed no longer reads the ratings
  of every Showing Off post on it. The batched read (`useRatingSummaries`) still exists but the feed does not use it.

## The waiting list and the notification

- The waiting list (the sheet that **Review** opens) links to each post: "Go to post" opens the post page,
  `/post/:id` ([feed.md](feed.md)), whether or not the post is among the newest on the feed's page.
- The author is told when a post is rated (kind `rating`, see [notifications.md](notifications.md)).

## Failure and privacy

- Every error is an `AppError` with fixed copy from `src/lib/errors.ts`. The server's text stays in
  the error's cause and is never shown.
- With Supabase not configured, nothing is read or written, and the feed shows its empty state.
- Query keys are scoped by user id (`ratingKeys`), so nothing carries over between people.
- Only display names are selected. No email is read, shown or sent by this feature.
- Scores are subjective. The copy says so, and the rating UI has no roast or joke copy.
