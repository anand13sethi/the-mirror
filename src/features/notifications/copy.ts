// Every line of notification copy in the app: the bell, its panel, and each notification. The tone
// is roast: short, playful humiliation, never cruel. Nothing here is ever about anyone's body shape,
// and nothing mentions an email. The only name used is the display name the database already gives
// (the actor's). Each kind has eleven lines, and one is picked at random for each notification.
// The pick is random across notifications but fixed for one notification, so it does not change
// every time the bell re-renders. The owner approved this copy on 16 Dec 2026.

import type { NotificationKind } from './types'

/** Used when the actor's display name is not known. */
const SOMEONE = 'Someone'

/** The placeholder every actor line uses. */
const WHO = '{who}'

const LINES: Record<NotificationKind, readonly string[]> = {
  reaction: [
    `${WHO} reacted to your post. The group noticed. Don't let it go to your head.`,
    `${WHO} liked your post. Quick, before they change their mind.`,
    `${WHO} reacted to your post. Someone is reading your updates, which is more than your gym bag can say.`,
    `${WHO} hit a reaction on your post. Enjoy it, it's the most attention you'll get this week.`,
    `${WHO} reacted to your post. Clearly you're the highlight of their scroll.`,
    `${WHO} reacted to your post. Pretend you planned to be this good.`,
    `${WHO} spent two seconds on your post and reacted. Don't waste their time.`,
    `${WHO} thinks your post deserves a reaction. Let that sink in gently.`,
    `${WHO} reacted to your post. The bar was low, and you still had to be lucky to clear it.`,
    `${WHO} saw your post and reacted. Stop pretending you weren't waiting for it.`,
    `${WHO} reacted to your post. Your ego just got a free workout.`,
  ],
  comment: [
    `${WHO} commented on your post. Reply before they get smug about it.`,
    `${WHO} left a comment on your post. Reply, or everyone will assume you're hiding.`,
    `${WHO} commented on your post. They have opinions. You have a reply to write.`,
    `${WHO} wrote on your post. Reply fast, or the silence will say more than you can.`,
    `${WHO} commented on your post. Answering is the least you can do.`,
    `${WHO} has written something on your post. Go reply before the thread gets a second page.`,
    `${WHO} commented on your post. Hope it's a compliment, because your reply goes on record.`,
    `${WHO} left a comment. Reply, or accept being the group's free entertainment.`,
    `${WHO} commented on your post. You can ignore it, but everyone will watch you do it.`,
    `${WHO} said something on your post. Go face the music, champ.`,
    `${WHO} commented on your post. Read it, reply, and try not to look too pleased.`,
  ],
  proposal: [
    `${WHO} put someone up for a vote. Choose wisely, or at least loudly.`,
    `${WHO} nominated someone for the group. Vote as if the group's reputation depends on it, because it does.`,
    `${WHO} has proposed a new member. Go vote before the wrong person gets in.`,
    `${WHO} dragged a new name up for a vote. Your call, and your credibility.`,
    `${WHO} has a nominee. Cast your vote, and try not to show your bias.`,
    `${WHO} put a stranger up for a vote. Interview them with your eyes first.`,
    `${WHO} is recruiting. Go vote, and don't let them pick the vibes alone.`,
    `${WHO} nominated someone. The vote is open, so no hiding in the back row.`,
    `${WHO} proposed a new member. Vote yes or no, but don't abstain like a coward.`,
    `${WHO} put a name forward. Decide now, before the group decides you for them.`,
    `${WHO} wants a new member in. Your vote is the only thing between the group and chaos.`,
  ],
  decision: [
    'Your nomination has been decided. Check Home, brave soul.',
    'The vote is in. Check Home and face the verdict like an adult.',
    'The group has decided. Go and see whether you are in, brave soul.',
    'Your nomination is decided. Check Home and brace yourself.',
    'A decision has been made about your nomination. Check Home, and no crying in the feed.',
    'The verdict is in. The group has spoken, and it was not unanimous.',
    'Your nomination has been decided. Hurry to Home before someone changes their vote.',
    'The vote closed. Check Home to see how the group really feels about you.',
    'The decision is out. Home has the details, and the group has the bragging rights.',
    'Your nomination was decided. Check Home, and enjoy the suspense you caused.',
    'The vote on your nomination is done. Head to Home, brave soul, and see the damage.',
  ],
  weekly_report: [
    "This week's report is up. No hiding from it now.",
    'The weekly report is out. Your streak has been reviewed by a jury of your friends.',
    "This week's report is up. Go and look your numbers in the eye.",
    'The report is up. Every skipped workout and missed bedtime is now public record.',
    "This week's report has landed. Go and see how you did, and how the others did better.",
    'The weekly report is published. No excuses, only numbers.',
    "This week's report is up. Your sleep days are on display for everyone to judge.",
    'The report is out. Find out whether you hit your targets or just hit snooze.',
    'The weekly report is live. Check it before someone else quotes it at you.',
    "This week's report is up. The leaderboard has opinions about you.",
    'The report is up. The group has been counting, and so has the app.',
  ],
  checkin_reminder: [
    "It's 11 PM and today's check-in is still blank. Don't make us send a search party.",
    '11 PM and your check-in is still empty. The app is starting to take it personally.',
    "Today's check-in is still blank at 11 PM. Your sleep, workout and steps are waiting for a confession.",
    "It's 11 PM and your check-in is blank. A bold choice for someone in this group.",
    'Still no check-in at 11 PM? Even your phone is judging you now.',
    "Your check-in is blank and it's 11 PM. Fill it in before the group assumes you slept through the day.",
    '11 PM check-in reminder: three quick questions, zero excuses. It closes at 11:55, so go.',
    "Today's check-in is still empty. Even your alarm clock would be disappointed.",
    "It's 11 PM and your check-in is blank. The streak will not defend itself.",
    'Blank check-in at 11 PM. Your future self is already writing the excuse for you.',
    "Eleven o'clock and no check-in yet. Sleep, workout, steps: three boxes, and the door shuts at 11:55.",
  ],
  // Owner to review: the one line that nags about the scale.
  weigh_in_reminder: [
    "Monday, 8 AM. This week's entry is still empty, and the scale will not log itself.",
    'Monday morning and the weigh-in is blank. The scale is patiently waiting to be disappointed.',
    '8 AM on a Monday. Your weigh-in is empty, and so is your excuse list.',
    'The week starts with a blank weigh-in. Step on the scale before it steps on you.',
    "Weigh-in reminder: it's Monday, your entry is blank, and everyone can see the empty space.",
    'Your weekly body check-in is still empty on a Monday morning. Brave start to the week.',
    'Monday, 8 AM, no weigh-in yet. Even the scale is wondering where you have been.',
    "This week's weigh-in is still blank. Walk over, stand on the scale, and get it done.",
    'Blank weigh-in on a Monday. The week is young, and so is your credibility.',
    "Eight o'clock and nothing logged. The scale cannot log itself, champ.",
    'Your weigh-in for the week is missing. Step up, step on, and stop hiding from the number.',
  ],
  // The new 'post' kind (a member posted to the group). Approved by the owner on 17 Dec 2026.
  post: [
    `${WHO} just posted. Go see what they've been up to before the group does.`,
    `${WHO} posted to the group. Your move: react, comment, or fall behind.`,
    `${WHO} has a new post up. Everyone else has already seen it.`,
    `${WHO} posted. The group is reading, so make your own update worth a look.`,
    `New post from ${WHO}. Go on, prove you're keeping up.`,
    `${WHO} shared something with the group. Silence will be noticed.`,
    `${WHO} posted an update. Don't be the only one who hasn't reacted.`,
    `${WHO} is on the board again. Check the feed before the feed checks you.`,
    `${WHO} posted to the group. Keep up, or the feed will keep up without you.`,
    `${WHO} made a post. Show up in the comments, or it will look like you're hiding.`,
    `${WHO} posted. Somebody has to be the first to react, and it may as well be you.`,
  ],
  rating: [
    `${WHO} rated your post. The scores are subjective, which is the only mercy here.`,
    `${WHO} has rated your post. Don't open it on the train.`,
    `${WHO} rated your showing off. Your face, hair and presentation are now under review.`,
    `${WHO} gave your post a rating. It's not an award, but it's close enough to brag about.`,
    `${WHO} rated your post. Brace yourself, the group has an opinion about your grooming.`,
    `${WHO} rated your showing off. Honesty is not the group's strong point, so enjoy the scores.`,
    `${WHO} put their scores on your post. Subjective, sure. Still stings.`,
    `${WHO} rated your post. The jury has spoken, and it is handing out numbers.`,
    `${WHO} has scored your showing off. Go and see how the group views your hair.`,
    `${WHO} rated your post. Your presentation just got a grade. Check Home.`,
    `${WHO} rated your showing off. Don't read the average out loud.`,
  ],
  // The kinds below are new (replies, mentions, nudges and pokes). Pending the owner's approval.
  thread_reply: [
    `${WHO} replied in a thread you commented on. Go finish what you started.`,
    `${WHO} added to a conversation you're in. Your last comment is looking lonely.`,
    `${WHO} replied after your comment. Don't leave them hanging, champ.`,
    `${WHO} just joined the thread you're in. The plot thickens, and you're in it.`,
    `${WHO} replied in the thread. You're on the record, so keep up.`,
    `${WHO} has something to say in a thread you joined. Read it before you're the only one who hasn't.`,
    `${WHO} replied. The thread you commented on has moved on without you.`,
    `${WHO} commented on a post you also commented on. Great minds, nosy habits.`,
    `${WHO} replied in a thread you're part of. Silence now looks like running away.`,
    `${WHO} keeps the thread going. Show up, or watch it become about you.`,
    `${WHO} replied where you commented. Your take was brave, so defend it.`,
  ],
  mention: [
    `${WHO} mentioned you in a comment. They want your attention, and now they have it.`,
    `${WHO} tagged you in a comment. Go and see what you did.`,
    `${WHO} brought your name up in a comment. Praise or callout? Only one way to find out.`,
    `${WHO} mentioned you. The group is looking at you, so don't ignore it.`,
    `${WHO} pulled you into a comment. Resistance is futile, replying is mandatory.`,
    `${WHO} typed your name in a comment. Hurry, before the thread answers for you.`,
    `${WHO} dragged you into a comment thread. Show up and make it worth it.`,
    `${WHO} mentioned you. You've been summoned, and the comments are waiting.`,
    `${WHO} called you out in a comment, or called you in. Go and see which.`,
    `${WHO} tagged you. Pretend you're not curious, then read it immediately.`,
    `${WHO} mentioned you in a comment. Fame is a heavy burden, so reply lightly.`,
  ],
  streak_risk: [
    'The week ends Sunday and your workout and steps targets still have gaps. Fix it while you can.',
    'Your streak is wobbling. The weekend is the last chance to get your workouts and steps in.',
    'Workout days and steps days are still short this week. Your streak is looking nervous.',
    'The weekend is here and your targets are not. Move something, preferably your legs.',
    'Your weekly streak is wobbling. A walk and a workout would steady it.',
    "This week's targets still need days. The streak will not hold itself up.",
    'Streak at risk. The group is watching it slip, so move before they comment.',
    'Your week is not finished, and neither are your targets. Go earn the streak.',
    'The week is almost over and your targets are still hungry. Lace up before the weekend is gone.',
    'Your workouts and steps are behind this week. Sunday is a deadline, not a suggestion.',
    'Streak at risk. Your sofa has been very supportive, but your targets disagree.',
  ],
  comeback: [
    'Three days, no post, no check-in. The group has started telling stories about you.',
    'It has been a few days. Your absence has been noted, discussed and mildly enjoyed.',
    "You've gone quiet. The feed has been suspiciously calm without you.",
    'Three days of nothing. Even your phone is wondering where you went.',
    "The group hasn't heard from you in days. Check in and prove you're alive.",
    'Still alive? A quick check-in would settle the rumours.',
    'Your last update is gathering dust. Come back and post something.',
    'It has been three days. The leaderboard moved on without you, but it will forgive you.',
    "A few days of silence. Come back with a check-in, and we'll pretend we didn't notice.",
    'The group has been wondering where you went. Say something, anything.',
    'Three quiet days. The comeback starts with one check-in, so make it a good one.',
  ],
  poke: [
    `${WHO} poked you. Your check-in is still blank, and they noticed.`,
    `${WHO} is nudging you to check in. Subtle, like a brick.`,
    `${WHO} poked you. The check-in isn't going to fill itself.`,
    `${WHO} noticed your empty check-in and is not letting it slide.`,
    `${WHO} poked you. Go check in before they tell the others.`,
    `${WHO} is nagging on the group's behalf. Check in and make it stop.`,
    `${WHO} poked you, because your blank check-in was getting lonely.`,
    `${WHO} says it's time to check in. Argue with them after you've done it.`,
    `${WHO} poked you. Consider it a gentle shove toward the check-in.`,
    `${WHO} is waiting on your check-in. Don't make a friend wait.`,
    `${WHO} poked you. Three boxes, one minute, then you're free.`,
  ],
}

/** A stable number from a string (djb2), used to pick one line for one notification. */
function hash(text: string): number {
  let h = 5381
  for (let i = 0; i < text.length; i += 1) {
    h = (h * 33 + text.charCodeAt(i)) >>> 0
  }
  return h
}

/**
 * The line shown for one notification. `actorName` is the display name, or null. `seed` is the
 * notification's id: the same notification always shows the same line, and different notifications
 * get different lines at random.
 */
export function notificationCopy(
  kind: NotificationKind,
  actorName: string | null,
  seed: string = '',
): string {
  const who = actorName?.trim() ? actorName.trim() : SOMEONE
  const lines = LINES[kind]
  const line = lines[hash(`${kind}:${seed}`) % lines.length] ?? lines[0] ?? ''
  return line.replaceAll(WHO, who)
}

/** The number of roast lines each kind has. The tests check this is at least ten. */
export function linesFor(kind: NotificationKind): readonly string[] {
  return LINES[kind]
}

/** The bell and its panel. */
export const BELL_COPY = {
  label: 'Notifications',
  title: 'Notifications',
  empty: 'All quiet. Suspiciously quiet.',
  markAllRead: 'Mark all as read',
  markedAllRead: 'Everything is read. Look at you, being responsible.',
  unread: 'Unread',
  /** Several unread posts folded into one line. */
  newPosts: (count: number) => `${count} new posts from the group. They're pulling ahead of you.`,
  loading: 'Loading your notifications…',
  loadFailed: "Your notifications couldn't be loaded",
  retry: 'Try again',
}

/** The phone notification shown from this device, right after phone notifications are turned on. */
export const PUSH_COPY = {
  title: 'The Mirror',
  enabled: "You're set. We'll nag you at 11 PM.",
}

/** The one-time card on Home that asks a member to turn on phone notifications. */
export const PROMPT_COPY = {
  enableTitle: 'Get nudged where it counts.',
  enableBody:
    "A reminder at 11 PM if you haven't checked in, and a buzz when the group posts. Hard to claim you didn't know.",
  enableButton: 'Turn on the 11 PM nudge',
  installTitle: 'Add The Mirror to your Home Screen.',
  installBody: 'iPhone only sends notifications to apps on the Home Screen. It takes three taps.',
  installSteps: [
    'Tap the Share button in Safari.',
    'Choose Add to Home Screen.',
    'Open The Mirror from your Home Screen and turn on the nudge there.',
  ],
  blockedTitle: 'Notifications are blocked.',
  blockedBody: 'You said no earlier, so the 11 PM nudge cannot reach you. It is easy to undo.',
  blockedSteps: [
    'Open Settings, then Notifications, then The Mirror. In a desktop browser, use the lock icon by the address.',
    'Switch on Allow Notifications.',
    'Come back here and tap Check again.',
  ],
  checkAgain: 'Check again',
  notNow: 'Not now',
}

/** The Notifications section on Profile. */
export const SECTION_COPY = {
  title: 'Notifications',
  body: 'Choose what reaches you, and whether your phone gets the 11 PM nudge.',
  button: 'Notification settings',
}
