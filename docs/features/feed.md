# Feed and posting

The group's feed on Home, the composer at `/update` that makes Update and Showing Off posts, and the
reactions, comments and own-post delete that go with them. Schema and row level security are in
[database.md](../database.md); the layers and the dependency rule are in
[architecture.md](../architecture.md).

## What exists

- **Composer** (`src/features/composer/`, route `src/routes/update.tsx`). Two kinds on one form:
  - **Update**: a category (General update, Workout, Walking / steps, Meal / nutrition, Personal best),
    text, an optional photo. Text or a photo is required.
  - **Showing Off**: a category (Face & Skin, Hair, Lifestyle & Presentation, Outfit / Wardrobe,
    Grooming / Style), a photo that is required, and an optional caption.
  - Group challenges are not offered.
- **Feed** (`src/features/feed/`, "From the circle" on Home). Posts newest first, 20 per page with
  a "Load more" button, and an empty state when there are none. A photo post is a tall card (a minimum
  of 468px, 480px from 641px wide). A text-only post is half as tall (236px, 240px from 641px wide),
  with its quote clamped to two lines; the whole text is in the sheet. A minimum height, so larger
  text grows a card instead of clipping it:
  - **A photo post** is a portrait-friendly crop with the author, time, text, reactions, comments and
    audience in a lower overlay and a visible "Tap to view". Tapping the photo opens the original
    fullscreen (scroll locked, Escape, outside tap or the close button, focus returned to the photo).
    Tapping the caption opens the whole post.
  - **A text-only post** is a soft colour field with the text set as a quote (two lines), so it never
    looks like a missing photo. Tapping it opens the whole post.
  - **Every post** has a quiet audience line: "Visible to the circle", plus "Body metrics stay private" on a
    check-in and "Feedback is voluntary and attributed" on Showing Off.
  - Six reactions (🔥 💪 👏 😂 💀 🙌), one per emoji per person, chosen in a popover from one button. A press
    toggles your own and shows at once, before the server answers. Only that post's reactions wait on
    the server, and reactions to one post are sent in the order they were pressed. Nothing else in the
    feed is disabled while one is sent. When the last reaction in a burst settles, the feed is read
    again once, so the counts match the database (this includes a failed reaction).
  - **The post sheet** ("Comments, N", or the Review button on Showing Off): the whole text, the photo (tap to
    open it fullscreen), the peer ratings of a Showing Off post, the comments (read oldest first, added with
    1 to 500 characters), and delete for your own Update or Showing Off post, after a confirm step.
  - "N posts are waiting for your rating" (a line with **Review**) sits above the feed; the count comes
    from the Home counts, and **Review** opens a sheet listing up to five Showing Off posts to rate. The
    sheet's "Go to post" link closes it and is shown only for a post that is on the page.
- **Check-in posts** (kind `checkin`, made by the database when a daily check-in is saved) appear in the
  feed as "Daily check-in", with what was logged and one line on the wins (appreciation) and losses (roast).
  Their author cannot delete them. See [D-42](../decisions.md#d-42-the-check-in-post-says-what-was-logged-with-a-wins-and-losses-line).

## What it reads and writes

| Action                        | Reads or writes                                                                                                                   | Who the database allows                                                     |
| ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------- |
| Read the feed                 | `posts`, with the author's `profiles.display_name`                                                                                | Members and the Ghost                                                       |
| Reaction counts               | `reactions` for the posts on the page                                                                                             | Members and the Ghost read; members write their own                         |
| Comment counts                | `comments` for the posts on the page                                                                                              | Members and the Ghost                                                       |
| Photo on a post               | `post-photos` bucket, through a signed link that lasts an hour (one request per page, reused until ten minutes before it expires) | Members and the Ghost read                                                  |
| Post an Update or Showing Off | Upload to `post-photos/<your id>/<random name>`, then insert into `posts`                                                         | Members only, their own rows and folder                                     |
| React                         | Insert or delete your own row in `reactions`                                                                                      | Members, their own rows                                                     |
| Comment                       | Insert into `comments` as yourself                                                                                                | Members, their own rows                                                     |
| Read comments                 | `comments` with the author's `profiles.display_name`                                                                              | Members and the Ghost                                                       |
| Delete a post                 | Delete the `posts` row, then remove its photo                                                                                     | The author (not check-ins). The Ghost can, but the UI does not offer it yet |

Only display names are ever selected. No email is read, shown or sent by this feature.

## Rules checked in the app

The app checks these before it asks, so people see the message next to the field. The database checks
them again and remains the boundary.

- An Update needs text or a photo. A Showing Off post needs a photo.
- Categories are only the lists above.
- Post text is at most 1000 characters (the database limit). Length counts characters, not bytes.
- A photo is JPEG, PNG or WebP, and 25 MB or less to pick. Before upload the browser makes the copy that is stored, which must be 5 MB or less: rotated upright, the longest side at most 1600 px, re-encoded as WebP (JPEG where the browser cannot encode WebP). Re-encoding also drops the camera's metadata, such as location. The original never leaves the device. See `src/features/composer/photo-resize.ts`.
- A comment is 1 to 500 characters after trimming.
- Reactions are the six emoji above and nothing else.
- The upload happens first. If saving the post then fails, the uploaded photo is removed again.

## Failure and privacy

- Every error is an `AppError` with fixed copy from `src/lib/errors.ts`. The server's own text stays in
  the error's cause and is never shown.
- With Supabase not configured, the feed shows its empty state and the composer says posting is not
  available. Neither makes a call.
- Query keys are scoped by user id (`feedKeys`), so nothing carries over between people.
- The feed's posts are kept on the device between visits (see [architecture.md](../architecture.md#the-query-cache-kept-on-the-device)). Photo links are kept with those posts (they stop working within the hour), per user, and forgotten on sign-out. A photo that fails to load forgets its link and reads the feed again, once per post.
- Showing Off posts show the peer rating panel (see [ratings.md](ratings.md)). Update and check-in posts do not.
- The Ghost reads the feed but cannot post, react or comment. For the Ghost, reactions are disabled, the
  comment box is hidden, and the composer shows "Only members can post". The database refuses the writes
  anyway.

## Not covered yet

- **Ghost delete** of any post. The database allows it; this feature leaves it out.
- **Rating notifications** to the author. They wait for the notifications feature to be merged.
- **Group challenges.** Off by decision.
- **Live updates.** The feed refreshes when the window regains focus, after your own actions, and when
  you press "Load more". Nothing is pushed.
- **Editing posts, and deleting comments.** Neither is offered.
- **Stray photos.** If removing a deleted post's photo fails, the file stays in the private bucket. It is
  harmless, and nothing clears it yet.
- **Photo links** last an hour and are reused until ten minutes before they expire. When a photo fails to load, the feed asks for fresh links once per post.
- **Paging by offset.** A post deleted while you page can be skipped until the feed is read again. A new
  post can show up twice across pages; the feed shows it once.
- **Notifications** about reactions or comments.
