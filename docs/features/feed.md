# Feed and posting

The group's feed on Home, the composer at `/update` that makes Update, Showing Off and Poll posts,
the post page at `/post/:id`, and the reactions, comments, edits and deletes that go with them.
Schema and row level security are in [database.md](../database.md); the layers and the dependency
rule are in [architecture.md](../architecture.md).

## What exists

- **Composer** (`src/features/composer/`, route `src/routes/update.tsx`). Three post kinds on one page, plus Metrics:
  - **Update**: a category as one-tap chips (General update, the default; Workout; Walking / steps;
    Meal / nutrition; Personal best), text, an optional photo. Text or a photo is required. Under
    Workout: "Marks today's check-in as a workout day."
  - **Showing Off**: a category (Face & Skin, Hair, Lifestyle & Presentation, Outfit / Wardrobe,
    Grooming / Style), a photo that is required, and an optional caption.
  - **Poll**: a question and two to four options ([below](#polls)).
  - Group challenges are not offered.
  - Offline, the post button is disabled and the form says "You're offline, so posting is paused until you're back."
- **Feed** (`src/features/feed/`, "From the circle" on Home). Posts newest first, 20 per page with
  a "Load more" button, and an empty state when there are none. A photo post is a tall card (a minimum
  of 468px, 480px from 641px wide). A text-only post is half as tall (236px, 240px from 641px wide),
  with its quote clamped to two lines and a "more" cue when the text is cut off; the whole text is in the
  sheet. Loading placeholders have the shape of a text card. Cards are memoised, so a reaction on one
  post does not redraw the others.
  - **A photo post** is a portrait-friendly crop with the author, time, text, reactions, comments and
    audience in a lower overlay and a visible "Tap to view". Tapping the photo opens the original
    fullscreen (scroll locked, Escape, outside tap or the close button, focus returned to the photo).
    Tapping the caption opens the whole post.
  - **A text-only post** is a soft colour field with the text set as a quote (two lines), so it never
    looks like a missing photo. Tapping it opens the whole post.
  - **Every post** has a quiet audience line: "Visible to the circle", plus "Body metrics stay private" on a
    check-in and "Feedback is voluntary and attributed" on Showing Off. A post whose text was changed says
    "· edited" after its time.
  - Six reactions (🔥 💪 👏 😂 💀 🙌), one per emoji per person, chosen in a popover from one button. The
    popover and the post sheet say who reacted by display name ("🔥 You, Asha, 2 others"). A press toggles
    your own and shows at once, before the server answers. Only that post's reactions wait on the server,
    and reactions to one post are sent in the order they were pressed. Nothing else in the feed is
    disabled while one is sent. When a burst settles, only the touched posts' reactions are read again, so
    the counts match the database (this includes a failed reaction).
  - **The post sheet** ("Comments, N", or the Review button on Showing Off): the whole text, the photo (tap to
    open it fullscreen), who reacted, the peer ratings of a Showing Off post (loaded when the sheet opens),
    the comments (read oldest first, added with 1 to 500 characters), edit and delete for your own post.
  - "N posts are waiting for your rating" (a line with **Review**) sits above the feed; the count comes
    from the Home counts, and **Review** opens a sheet listing up to five Showing Off posts to rate. Each
    row's "Go to post" opens `/post/:id`, so it works for a post that is not on the page. The line is
    hidden while a filter is on.
- **Check-in posts** (kind `checkin`, made by the database when a daily check-in is saved) appear in the
  feed as "Daily check-in", with what was logged and one line on the wins (appreciation) and losses (roast).
  They cannot be edited, and their author cannot delete them. See [D-42](../decisions.md#d-42-the-check-in-post-says-what-was-logged-with-a-wins-and-losses-line).
- **The post page** (`/post/:id`, `PostPage`). The same sheet, opened on its own page, for links from phone
  notifications and the bell. A post that is already in the feed's cache shows at once while the page reads
  its own copy. A post that was deleted, or that the person cannot read, shows "This post isn't here" with a
  way back to the feed; any other failure shows a safe message with a retry. Closing the page goes back, or
  to Home when the page was the first one opened.

## Filters and search

A bar above the feed: a search box (waits 350 ms after typing stops), a category list (each update
category, each Showing Off category, Polls, Daily check-ins), a member list, a **Personal bests** toggle
(one tap, the update category of that name) and "Clear filters". The search is done by the database
(`ilike` on the post text, the characters `%`, `_` and `\` escaped), so it covers posts that are not on the
page. A filtered feed is paged the same way, is never kept on the device, and says "Nothing matches" with a
way back when it finds nothing. Search covers post text only: not comments, names or poll options.

## Editing your own post

The author of an Update, Showing Off or Poll post can change its text for 10 minutes ("Edit text" in the
sheet, shown only while the window is open). The database enforces the window, and sets `edited_at`;
the app says "The 10 minutes to edit this post are over." if it is too late by the time Save is pressed.
An Update with no photo and a poll cannot be edited to empty. Check-in posts and recaps cannot be edited;
neither can the category, the photo, comments or reactions. [D-57](../decisions.md#d-57-post-text-can-be-edited-for-10-minutes-reverses-d-34-for-posts-only).

## Polls

A Poll post is a question (up to 200 characters) with two to four options (up to 60 characters, no two the
same ignoring case). Each member has one vote and can change it; votes show the voters' display names;
nobody has to vote. A poll is voted on in the post sheet (the card says Vote, or See votes once you have
voted). Votes show at once and are undone with a message if saving fails. The Ghost sees the votes and
cannot vote. [D-58](../decisions.md#d-58-polls).

## The weekly recap

One post of kind `recap` per published week, written by the database when the weekly report is stored.
It has no author ("The Mirror"), sends no new-post notification, is reacted to and commented on like any
post, can be deleted only by the Ghost, and says "See the week in full" (an anchor to the leaderboard
heading on Home). The newest recap sits at the top of the unfiltered feed for three days, then takes its
place by date. The awards come from behaviour only, never body metrics or appearance ratings. Ties are
shared; an award nobody stands out for is left out ([D-59](../decisions.md#d-59-the-weekly-recap-card)).

Copy, approved by the owner on 25 Dec 2026:

| Award             | One-liner                               | Detail line                                       |
| ----------------- | --------------------------------------- | ------------------------------------------------- |
| Most consistent   | Showed up when it counted.              | N check-in days                                   |
| Streak keeper     | The chain is still alive.               | N weeks in a row                                  |
| Most-hyped post   | The post everyone had to react to.      | N reactions, with "See the post"                  |
| Sleep champion    | Seven hours or more, night after night. | N nights                                          |
| Couch MVP (roast) | Gave the sofa its best week.            | "No days over 8k steps" or "N days over 8k steps" |

## Comments and mentions

- A comment is 1 to 500 characters. The box grows with the text, up to a limit.
- **Delete your own comment**, after one confirm step. The Ghost can delete any comment. The thread is read
  again and the count goes down by one.
- **Mentions.** Typing `@` opens a list of the other members' display names (never an email, never you);
  it narrows as you type, and works with the arrow keys, Enter or Tab, and Escape. Picking a name inserts
  `@Name` and adds that member's id to the comment's `mention_ids`. An id is sent only while its `@Name`
  is still in the text. The column and the notification it causes belong to the Notifications work
  ([D-63](../decisions.md#d-63-comments-delete-your-own-grow-with-the-text-mention-a-member)).
- Offline, the box says "You're offline, so commenting is paused until you're back." and the button is disabled.

## What it reads and writes

| Action                        | Reads or writes                                                                                                                                      | Who the database allows                                                |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| Read a page of the feed       | One request: `posts` with the author's `profiles.display_name`, `reactions` with the reactors' names, `comments(count)`, and poll options with votes | Members and the Ghost                                                  |
| Read one post                 | The same select, by id                                                                                                                               | Members and the Ghost                                                  |
| Reload reactions              | `reactions` for the posts that were touched                                                                                                          | Members and the Ghost read; members write their own                    |
| Photo on a post               | `post-photos` bucket, through a signed link that lasts an hour (one request per page; kept on the device until ten minutes before it expires)        | Members and the Ghost read                                             |
| Post an Update or Showing Off | Upload to `post-photos/<your id>/<random name>`, then insert into `posts`                                                                            | Members only, their own rows and folder                                |
| Post a poll                   | `create_poll(question, options)`                                                                                                                     | Members only                                                           |
| Vote                          | `vote_in_poll(option)`                                                                                                                               | Members only                                                           |
| Edit post text                | Update `posts.body`                                                                                                                                  | The author, a member, for 10 minutes, not check-ins or recaps          |
| React                         | Insert or delete your own row in `reactions`                                                                                                         | Members, their own rows                                                |
| Comment                       | Insert into `comments` as yourself (with `mention_ids` when someone is mentioned)                                                                    | Members, their own rows                                                |
| Read comments                 | `comments` with the author's `profiles.display_name`                                                                                                 | Members and the Ghost                                                  |
| Delete a comment              | Delete the `comments` row                                                                                                                            | The author. The Ghost can delete any                                   |
| Delete a post                 | Delete the `posts` row. A trigger queues its photo for removal ([database.md](../database.md#photo-cleanup))                                         | The author (not check-ins). The Ghost can delete any, including recaps |

Only display names are ever selected. No email is read, shown or sent by this feature. The feed never
reads body metrics.

## Rules checked in the app

The app checks these before it asks, so people see the message next to the field. The database checks
them again and remains the boundary.

- An Update needs text or a photo. A Showing Off post needs a photo. A poll needs a question and two to four different options.
- Categories are only the lists above.
- Post text is at most 1000 characters (the database limit). Length counts characters, not bytes.
- A photo is JPEG, PNG or WebP, and 25 MB or less to pick. Before upload the browser makes the copy that is stored, which must be 5 MB or less: rotated upright, the longest side at most 1600 px, re-encoded as WebP (JPEG where the browser cannot encode WebP). Re-encoding also drops the camera's metadata, such as location. The original never leaves the device, and the canvas used for the shrink is released afterwards. See `src/features/composer/photo-resize.ts`.
- A comment is 1 to 500 characters after trimming.
- Reactions are the six emoji above and nothing else.
- The upload happens first. If saving the post then fails, the uploaded photo is removed again.

Dates and times in this feature are formatted by `src/lib/date-format.ts`: a moment in the reader's time
zone, a `YYYY-MM-DD` day as that day.

## Offline and failures

- Offline (the browser says so), reactions, comments, votes and the post button are disabled, each with a
  short line saying why. Reading what is already on the device still works.
- A reaction or vote that could not be sent is **undone** with "Couldn't send your reaction, so it was
  undone." or "Couldn't save your vote, so it was undone."
- **Delete is immediate**: the post leaves the feed, "Post deleted" shows, and if the database refuses it comes
  back with "Couldn't delete the post. It's back in the feed."
- Every error is an `AppError` with fixed copy from `src/lib/errors.ts`. The server's own text stays in
  the error's cause and is never shown.
- With Supabase not configured, the feed shows its empty state and the composer says posting is not
  available. Neither makes a call.

## Privacy and what stays on the device

- Query keys are scoped by user id (`feedKeys`), so nothing carries over between people.
- **Only the first page** of the unfiltered feed is kept on the device between visits (see [architecture.md](../architecture.md#the-query-cache-kept-on-the-device)). Filtered feeds and single posts are not.
- **Photo links** are kept on the device with their expiry (`src/lib/signed-url-cache.ts`), so a photo is not downloaded again when the app is reopened within the hour. Links still last one hour, expired ones are dropped quietly, and all are removed on sign-out. A photo that fails to load is signed again and retried, once per post, without reading the feed again.
- Showing Off posts show the peer rating panel (see [ratings.md](ratings.md)). Update, poll, recap and check-in posts do not.
- The Ghost reads the feed but cannot post, react, comment, vote or rate. For the Ghost, reactions and votes are disabled, the
  comment box is hidden, and the composer shows "Only members can post". The Ghost can delete any post
  or comment. The database refuses the other writes anyway.

## Not covered yet

- **Rating notifications** to the author. They wait for the notifications feature to be merged.
- **Group challenges.** Off by decision.
- **Live updates.** The feed refreshes when the window regains focus, after your own actions, and when
  you press "Load more". Nothing is pushed.
- **Editing comments.** Not offered. Comments can only be deleted.
- **Searching comments, names or poll options.** Search covers post text.
- **Closing a poll.** A poll stays open.
- **Photo links** last an hour. When a photo fails to load, the feed asks for a fresh link once per post.
- **Notifications** about reactions or comments, and about mentions, are the Notifications work.
