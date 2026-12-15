# Product notes

> Docs index: [README](../README.md#docs-index). Related: [design](design.md), [auth](auth.md), [decisions](decisions.md#d-10-registration-model-an-account-is-not-a-membership).

Behaviours implied by the [wireframe](wireframes/the-mirror-wireframes.html). This is documentation only: none of it is implemented yet, and the wireframe is a prototype, so treat these as intent to confirm, not a spec. Quotes are the wireframe's own wording.

## Numbers in the wireframe are invented

Every health and activity number (weights, steps, workouts, heart rate, scores, rankings, counts, dates) is made-up demo data. Don't copy them into placeholders, tests or copy. Likewise the group name and member names are data that arrives later; the app must not hardcode them.

## Composer: three modes

Opened from the "Update" action (the phone bottom nav has no centre "Update" slot yet; where the composer lives is still to be decided).

| Mode        | Purpose                                          | Fields                                                                                                                               |
| ----------- | ------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------ |
| Update      | "Activity, workout, meal, milestone or thought." | What happened (text); category: General update, Workout, Walking / steps, Meal / nutrition, Personal best, Challenge; optional photo |
| Showing Off | "Optional photo post for peer feedback."         | What you're showing off: Face & Skin, Hair, Lifestyle & Presentation, Outfit / Wardrobe, Grooming / Style; photo; caption            |
| Metrics     | "Structured check-in. Skip what isn't due."      | Weight (kg); waist (cm), optional; workouts this week; average daily steps                                                           |

Showing Off posting is voluntary: "Your post will be available for attributed peer ratings. No photo is ever required on a schedule."

## Peer review

- Group members rate "Showing Off" posts in three categories: Face & Skin, Hair, Presentation (Lifestyle & Presentation).
- Ratings are attributed ("Rated by ..."), shown as an average out of 5 with a per-category breakdown and a "x of y members rated this" count.
- "Your ratings are visible to you."
- Scores are "subjective impressions, not objective measurements."
- The home page lists pending peer reviews for the member to complete.

## Metrics and missing data

- "Missing data is shown as missing, never silently treated as zero."
- Each value is synced, manual or missing: "distinguish synced, manual and missing data." Entries show how they were recorded (e.g. "Manual") and when ("Updated today", "Not entered this week").
- Check-ins are not all-or-nothing: "Not every metric needs a weekly update. Record what you have, skip what you don't." History marks a check-in Complete or Partial. A real check-in form should prefill previous values.
- My Progress has four tabs: Fitness, Body, Vanity, History.

## Membership

Members join by proposal and vote: "A member proposed adding a candidate. Admission requires group approval." and "No one can add a member unilaterally. Existing members vote before access is granted." A proposal tracks yes, no and pending votes.

## Leaderboard and challenges

- The weekly leaderboard is "Ranked by consistency, not by who can destroy their knees fastest."
- A group challenge runs for a set period (e.g. 7 days) with a shared total and a progress bar.
- Feed items: member activity posts, peer-review posts, and weekly auto-generated summaries, each with reactions and comments.

## Preferences and privacy

| Preference             | Description                                                     |
| ---------------------- | --------------------------------------------------------------- |
| Activity notifications | "Group posts and milestones"                                    |
| Accountability nudges  | "Reminders for your commitments"                                |
| Roast frequency        | "Behaviour-triggered, not random": Normal, Extra crispy, Gentle |
| Privacy                | "Review what the group can see"                                 |

"Your email and private account details are never displayed to group members." Sign out ends the session on this device.

## The Ghost

A separate, restricted platform console for global administration: users and accounts, groups and memberships, content moderation, metrics and data, plus an audit history. "Invisible to ordinary members, not exempt from audit logs." It is in no navigation. The wireframe is explicit that it is "a visual concept only": "Production access must be enforced server-side with strong authentication and audited."
