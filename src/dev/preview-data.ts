// Dev-only sample data for /preview.html. Fictional people and numbers; nothing here is real.
import { addDays, istDay, istWeekStart } from '@/features/checkins'
import type { BodyCheckin, DailyCheckin } from '@/features/checkins'
import type { FeedPost, ReactionEmoji } from '@/features/feed'
import type {
  AdminActionEntry,
  GhostMember,
  GhostWaitingAccount,
  MemberActivity,
  RecentPost,
} from '@/features/ghost'
import type { LatestReport, OwnReportLine, ReportMember } from '@/features/weekly-report'
import type { PokeTarget } from '@/features/membership'
import type { Notification } from '@/features/notifications'
import type { CircleGoal, Goal, ProgressPhoto, ReceivedRating } from '@/features/progress'

export const ME = { id: 'me', email: 'aditi@example.test', displayName: 'Aditi Rao' }

/** A soft, abstract portrait picture as an SVG data URL (800 by 1000), so no image files are needed. */
export function portrait(top: string, bottom: string, accent: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 800 1000"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect width="800" height="1000" fill="url(#g)"/><circle cx="560" cy="250" r="110" fill="${accent}" opacity=".55"/><path d="M0 760 C200 640 340 700 520 620 S720 600 800 640 V1000 H0Z" fill="${accent}" opacity=".35"/><path d="M0 860 C220 780 380 840 560 770 S740 760 800 790 V1000 H0Z" fill="#252a27" opacity=".28"/><ellipse cx="300" cy="470" rx="70" ry="82" fill="#252a27" opacity=".4"/><path d="M170 800 C170 640 230 570 300 570 S430 640 430 800Z" fill="#252a27" opacity=".4"/></svg>`
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`
}

const EMOJIS: ReactionEmoji[] = ['🔥', '💪', '👏', '😂', '💀', '🙌']

const REACTORS = ['Isha Nair', 'Rohan Mehta', 'Kabir Shah', 'Maya Iyer']

/** Counts per emoji, with the other people's names (the signed-in person is not in `names`). */
function reactions(counts: number[], mine: ReactionEmoji[] = []): FeedPost['reactions'] {
  return EMOJIS.map((emoji, index) => {
    const count = counts[index] ?? 0
    const isMine = mine.includes(emoji)
    return {
      emoji,
      count,
      mine: isMine,
      names: REACTORS.slice(0, Math.max(0, count - (isMine ? 1 : 0))),
    }
  })
}

function hoursAgo(hours: number): string {
  return new Date(Date.now() - hours * 3_600_000).toISOString()
}

export function feedPosts(): FeedPost[] {
  const base = {
    showingOffCategory: null,
    photoPath: null,
    editedAt: null,
    poll: null,
    recap: null,
  } as const
  return [
    {
      ...base,
      id: 'recap-1',
      kind: 'recap',
      authorId: null,
      authorName: null,
      createdAt: hoursAgo(1),
      updateCategory: null,
      body: '',
      photoUrl: null,
      reactions: reactions([3, 0, 2, 0, 0, 1], ['🔥']),
      commentCount: 1,
      recap: {
        week: istWeekStart(addDays(istDay(), -7)),
        awards: [
          { award: 'most_consistent', value: 7, winners: [{ name: 'Maya Iyer', postId: null }] },
          { award: 'streak_keeper', value: 4, winners: [{ name: 'Rohan Mehta', postId: null }] },
          {
            award: 'most_hyped',
            value: 9,
            winners: [{ name: 'Kabir Shah', postId: 'p3' }],
          },
          {
            award: 'sleep_champion',
            value: 5,
            winners: [
              { name: 'Isha Nair', postId: null },
              { name: 'Maya Iyer', postId: null },
            ],
          },
          { award: 'couch_mvp', value: 0, winners: [{ name: 'Kabir Shah', postId: null }] },
        ],
      },
    },
    {
      ...base,
      id: 'poll-1',
      kind: 'poll',
      authorId: 'u-isha',
      authorName: 'Isha Nair',
      createdAt: hoursAgo(1.5),
      updateCategory: null,
      body: 'Sunday long walk: morning or evening?',
      photoUrl: null,
      reactions: reactions([0, 1, 0, 0, 0, 0]),
      commentCount: 0,
      poll: [
        {
          id: 'o1',
          label: 'Morning, before the heat',
          voters: [
            { userId: 'u-rohan', name: 'Rohan Mehta' },
            { userId: 'u-maya', name: 'Maya Iyer' },
          ],
        },
        {
          id: 'o2',
          label: 'Evening, with snacks',
          voters: [{ userId: 'u-kabir', name: 'Kabir Shah' }],
        },
        { id: 'o3', label: 'Neither, I am resting', voters: [] },
      ],
    },
    {
      ...base,
      id: 'p1',
      kind: 'update',
      authorId: 'u-rohan',
      authorName: 'Rohan Mehta',
      createdAt: hoursAgo(2),
      updateCategory: 'workout',
      body: 'Legs, finally. Squats were humbling, the stairs afterwards were worse.',
      photoUrl: portrait('#c9d3c0', '#8f9c86', '#f3efe2'),
      reactions: reactions([4, 3, 2, 1, 0, 1], ['🔥']),
      commentCount: 3,
    },
    {
      ...base,
      id: 'p2',
      kind: 'update',
      authorId: 'u-isha',
      authorName: 'Isha Nair',
      createdAt: hoursAgo(5),
      updateCategory: 'general',
      body: 'Three days in a row of leaving the phone outside the bedroom. Sleep is suspiciously good.',
      photoUrl: null,
      photoPath: null,
      reactions: reactions([1, 0, 3, 2, 0, 0]),
      commentCount: 1,
    },
    {
      ...base,
      id: 'p3',
      kind: 'showing_off',
      authorId: 'u-kabir',
      authorName: 'Kabir Shah',
      createdAt: hoursAgo(9),
      updateCategory: null,
      showingOffCategory: 'lifestyle_presentation',
      body: 'New jacket, same excuses.',
      photoUrl: portrait('#d9c2b8', '#a77d6c', '#f6ebe2'),
      reactions: reactions([2, 0, 1, 3, 1, 0]),
      commentCount: 0,
    },
    {
      ...base,
      id: 'p4',
      kind: 'checkin',
      authorId: 'u-maya',
      authorName: 'Maya Iyer',
      createdAt: hoursAgo(14),
      updateCategory: null,
      body: 'Sleep 7.5h · Worked out · 9K steps\nWins: a proper night of sleep, you actually trained, 8K+ steps, the legs did the talking. Respect.',
      photoUrl: null,
      reactions: reactions([0, 1, 2, 0, 0, 0]),
      commentCount: 0,
    },
    {
      ...base,
      id: 'p5',
      kind: 'update',
      authorId: 'me',
      authorName: 'Aditi Rao',
      createdAt: hoursAgo(26),
      editedAt: hoursAgo(25.9),
      updateCategory: 'walking',
      body: 'Walked the long way home. 11k steps and one very smug podcast.',
      photoUrl: portrait('#c8d0dc', '#7f8ea6', '#f2f0e8'),
      reactions: reactions([0, 2, 4, 0, 0, 2], ['👏']),
      commentCount: 2,
    },
  ]
}

function member(
  userId: string,
  displayName: string,
  sleepDays: number,
  workoutDays: number,
  stepsDays: number,
  streak: number,
): ReportMember {
  const targetsHit = Number(sleepDays >= 7) + Number(workoutDays >= 3) + Number(stepsDays >= 3)
  return {
    userId,
    displayName,
    sleepDays,
    workoutDays,
    stepsDays,
    targetsHit,
    score: Math.round((targetsHit / 3) * 100),
    streak,
  }
}

export function reports(): LatestReport[] {
  const monday = istWeekStart(istDay())
  const weeks = Array.from({ length: 24 }, (_, index) => index + 1)
  return weeks.map((back, index) => ({
    weekStart: addDays(monday, -7 * back),
    publishedAt: new Date(Date.now() - back * 7 * 86_400_000).toISOString(),
    members: [
      member('me', 'Aditi Rao', 6 - (index % 2), 3, 3 - (index % 3 === 2 ? 1 : 0), 4 - index),
      member('u-rohan', 'Rohan Mehta', 7, 4, 4, 6),
      member('u-isha', 'Isha Nair', 5, 3, 2, 1),
      member('u-kabir', 'Kabir Shah', 4, 2, 3, 0),
      member('u-maya', 'Maya Iyer', 7, 3, 3, 3),
    ].map((row) => ({ ...row, streak: Math.max(0, row.streak) })),
  }))
}

/** A steady, repeatable wobble from -1 to 1 for a day number, so sample charts look real. */
function wobble(n: number, salt: number): number {
  return Math.sin(n * 12.9898 + salt * 78.233)
}

/** Daily check-ins for the last `weeks` weeks. Today is only included when `includeToday`. */
export function dailyCheckins(weeks: number, includeToday: boolean): DailyCheckin[] {
  const today = istDay()
  const rows: DailyCheckin[] = []
  for (let back = weeks * 7; back >= 0; back -= 1) {
    const day = addDays(today, -back)
    if (day === today && !includeToday) continue
    // Leave a few gaps so "not logged" is visible: single days, and one stretch of a week.
    if (back === 9 || back === 17 || back === 30) continue
    if (back >= 70 && back <= 76) continue
    // Sleep and steps drift upward a little over the months, with a wobble.
    const drift = (weeks * 7 - back) / (weeks * 7)
    const sleep = 6.2 + drift * 0.9 + wobble(back, 1) * 0.9
    const steps = 6.5 + drift * 2 + wobble(back, 2) * 3
    rows.push({
      id: `d-${day}`,
      day,
      sleepHours: Math.round(sleep * 2) / 2,
      workout: wobble(back, 3) > -0.15,
      stepsK: Math.max(1, Math.round(steps * 2) / 2),
    })
  }
  return rows
}

export function bodyCheckins(): BodyCheckin[] {
  const monday = istWeekStart(istDay())
  const joinWeeks = 22
  const rows: BodyCheckin[] = [
    {
      id: 'b-join',
      weekStart: addDays(monday, -7 * joinWeeks),
      isJoin: true,
      weightKg: 84.6,
      waistCm: 93,
      bodyFatPct: 25.2,
    },
  ]
  // A slow, uneven drift down with a few weeks not logged (the dashed bridges on the charts).
  const skipped = new Set([5, 6, 13, 14, 15])
  for (let week = 1; week < joinWeeks; week += 1) {
    if (skipped.has(week)) continue
    rows.push({
      id: `b-${week}`,
      weekStart: addDays(monday, -7 * (joinWeeks - week)),
      isJoin: false,
      weightKg: Math.round((84.4 - week * 0.2 + wobble(week, 4) * 0.5) * 10) / 10,
      waistCm:
        week % 7 === 3 ? null : Math.round((92.6 - week * 0.16 + wobble(week, 5) * 0.4) * 10) / 10,
      bodyFatPct:
        week % 3 === 0 ? null : Math.round((25 - week * 0.07 + wobble(week, 6) * 0.3) * 10) / 10,
    })
  }
  // This week is left open, so the weigh-in reminder shows.
  return rows
}

/** The caller's own line from each sample report. */
export function ownReportLines(): OwnReportLine[] {
  return reports().flatMap((report) => {
    const mine = report.members.find((row) => row.userId === ME.id)
    return mine
      ? [
          {
            weekStart: report.weekStart,
            sleepDays: mine.sleepDays,
            workoutDays: mine.workoutDays,
            stepsDays: mine.stepsDays,
            targetsHit: mine.targetsHit,
            streak: mine.streak,
          },
        ]
      : []
  })
}

/** A goal that began three weeks ago. */
export function sampleGoal(): Goal {
  const today = istDay()
  return {
    kind: 'workout_days',
    target: 4,
    startsOn: addDays(today, -21),
    endsOn: addDays(today, 35),
  }
}

export function circleGoals(): CircleGoal[] {
  const today = istDay()
  return [
    {
      userId: 'u-rohan',
      displayName: 'Rohan Mehta',
      kind: 'step_days',
      target: 5,
      endsOn: addDays(today, 40),
    },
    {
      userId: 'u-isha',
      displayName: 'Isha Nair',
      kind: 'sleep_nights',
      target: 6,
      endsOn: addDays(today, 20),
    },
  ]
}

/** Two private photos, a few weeks apart. */
export function progressPhotos(): ProgressPhoto[] {
  const monday = istWeekStart(istDay())
  return [
    {
      id: 'ph2',
      weekStart: addDays(monday, -14),
      path: 'me/two.webp',
      url: portrait('#e9ebe3', '#c9cfc0', '#687560'),
    },
    {
      id: 'ph1',
      weekStart: addDays(monday, -77),
      path: 'me/one.webp',
      url: portrait('#efe9e0', '#d8cdbd', '#9c6555'),
    },
  ]
}

/** What members scored the caller's Showing off posts, one entry per post, spread over months. */
export function receivedRatings(): ReceivedRating[] {
  const today = istDay()
  return Array.from({ length: 11 }, (_, index) => {
    const back = 150 - index * 14
    const day = addDays(today, -back)
    return {
      postId: `rp-${index}`,
      postedAt: `${day}T10:30:00Z`,
      ratedCount: 2 + (index % 3),
      faceSkin: Math.round((3.4 + index * 0.06 + wobble(index, 7) * 0.4) * 10) / 10,
      hair: Math.round((3.2 + index * 0.04 + wobble(index, 8) * 0.5) * 10) / 10,
      presentation: Math.round((3.6 + index * 0.07 + wobble(index, 9) * 0.3) * 10) / 10,
    }
  })
}

export function notifications(): Notification[] {
  return [
    {
      id: 'n1',
      kind: 'reaction',
      subjectId: 'p5',
      actorName: 'Rohan Mehta',
      createdAt: hoursAgo(1),
      readAt: null,
    },
    {
      id: 'n2',
      kind: 'checkin_reminder',
      subjectId: null,
      actorName: null,
      createdAt: hoursAgo(3),
      readAt: null,
    },
    {
      id: 'n4',
      kind: 'mention',
      subjectId: 'p2',
      actorName: 'Maya Iyer',
      createdAt: hoursAgo(2),
      readAt: null,
    },
    {
      id: 'n5',
      kind: 'poke',
      subjectId: null,
      actorName: 'Kabir Shah',
      createdAt: hoursAgo(4),
      readAt: null,
    },
    {
      id: 'n3',
      kind: 'weekly_report',
      subjectId: null,
      actorName: null,
      createdAt: hoursAgo(60),
      readAt: hoursAgo(50),
    },
  ]
}

/** What the Ghost's console shows in the preview: names, counts and dates only. */
export function ghostData(): {
  members: GhostMember[]
  waiting: GhostWaitingAccount[]
  posts: RecentPost[]
  overview: MemberActivity[]
  missedWeeks: string[]
  actions: AdminActionEntry[]
} {
  const monday = istWeekStart(istDay())
  return {
    members: [
      {
        id: 'u-isha',
        displayName: 'Isha Nair',
        joinedAt: hoursAgo(24 * 40),
        admittedByName: 'Rohan Mehta',
      },
      {
        id: 'u-kabir',
        displayName: 'Kabir Shah',
        joinedAt: hoursAgo(24 * 33),
        admittedByName: null,
      },
    ],
    waiting: [{ id: 'w1', displayName: 'Neel Kapoor', signedUpAt: hoursAgo(20) }],
    posts: [
      {
        id: 'p1',
        authorName: 'Isha Nair',
        kind: 'showing_off',
        createdAt: hoursAgo(3),
        body: '',
        photoUrl: portrait('#d8c3a5', '#8a9a8b', '#c97b63'),
      },
      {
        id: 'p2',
        authorName: 'Kabir Shah',
        kind: 'update',
        createdAt: hoursAgo(6),
        body: 'Took the stairs to the fourth floor, twice, on purpose. Nobody asked me to.',
        photoUrl: null,
      },
      {
        id: 'p3',
        authorName: 'Isha Nair',
        kind: 'checkin',
        createdAt: hoursAgo(8),
        body: '',
        photoUrl: null,
      },
    ],
    overview: [
      {
        userId: 'u-isha',
        displayName: 'Isha Nair',
        lastPostAt: hoursAgo(3),
        lastCheckinDay: istDay(),
        checkinDays14: 12,
        notificationsOn: true,
        pushEnabled: true,
      },
      {
        userId: 'u-kabir',
        displayName: 'Kabir Shah',
        lastPostAt: null,
        lastCheckinDay: addDays(istDay(), -6),
        checkinDays14: 3,
        notificationsOn: false,
        pushEnabled: false,
      },
    ],
    missedWeeks: [addDays(monday, -7), addDays(monday, -14)],
    actions: [
      {
        id: 'a1',
        action: 'admit',
        target: 'Kabir Shah',
        createdAt: hoursAgo(24 * 33),
        actorName: 'The Ghost',
      },
      {
        id: 'a2',
        action: 'delete_post',
        target: 'post by Isha Nair',
        createdAt: hoursAgo(24 * 5),
        actorName: 'The Ghost',
      },
    ],
  }
}

/** The other members as the circle sheet shows them: two have not checked in, one was already poked. */
export function pokeTargets(): PokeTarget[] {
  return [
    { id: 'u-rohan', displayName: 'Rohan Mehta', checkedInToday: true, pokedToday: false },
    { id: 'u-maya', displayName: 'Maya Iyer', checkedInToday: false, pokedToday: false },
    { id: 'u-kabir', displayName: 'Kabir Shah', checkedInToday: false, pokedToday: true },
  ]
}
