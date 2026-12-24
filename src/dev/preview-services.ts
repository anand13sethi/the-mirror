// Dev-only in-memory services for /preview.html. They answer with sample data and keep the little
// state needed to show interactions (a saved check-in, a reaction). The test fakes use vitest and
// cannot run in a browser, so these are plain objects.
import { AppError } from '@/lib/errors'
import type { AccessService } from '@/features/access'
import type { AuthService } from '@/features/auth'
import { istDay, type CheckinService, type DailyCheckin } from '@/features/checkins'
import type { ComposerService } from '@/features/composer'
import type { FeedComment, FeedPost, FeedService } from '@/features/feed'
import type { GhostService } from '@/features/ghost'
import type { HomeService } from '@/features/home'
import type { MembershipService } from '@/features/membership'
import type { NotificationService, PushService } from '@/features/notifications'
import type { ProfileService } from '@/features/profile'
import type { ProgressService } from '@/features/progress'
import type { RatingsService } from '@/features/ratings'
import type {
  LiveMember,
  ReportHistoryService,
  WeeklyReportService,
} from '@/features/weekly-report'
import {
  bodyCheckins,
  circleGoals,
  dailyCheckins,
  feedPosts,
  ghostData,
  ME,
  notifications,
  ownReportLines,
  pokeTargets,
  progressPhotos,
  receivedRatings,
  reports,
  sampleGoal,
} from './preview-data'

export type PreviewOptions = {
  /** Today's daily check-in is already saved. */
  checkedIn: boolean
  /** No posts yet. */
  emptyFeed: boolean
  /** Nobody waiting and no proposals when false; one waiting person and one open proposal when true. */
  membership: boolean
  /** No body check-ins at all. */
  noBody: boolean
  /** Signed in as the Ghost (admin, not a member). */
  admin?: boolean
  /** Signed in but not yet admitted. */
  waiting?: boolean
  /** No personal goal set. */
  noGoal: boolean
}

const wait = <T>(value: T) => new Promise<T>((resolve) => setTimeout(() => resolve(value), 30))

export function previewServices(options: PreviewOptions) {
  let posts: FeedPost[] = options.emptyFeed ? [] : feedPosts()
  const daily: DailyCheckin[] = dailyCheckins(52, options.checkedIn)
  const body = options.noBody ? [] : bodyCheckins()
  const comments: FeedComment[] = [
    {
      id: 'c1',
      authorId: 'u-isha',
      authorName: 'Isha Nair',
      body: 'Stairs are the real leg day.',
      createdAt: new Date(Date.now() - 3_600_000).toISOString(),
    },
    {
      id: 'c2',
      authorId: 'u-kabir',
      authorName: 'Kabir Shah',
      body: 'Noted. I will not be doing squats.',
      createdAt: new Date(Date.now() - 1_800_000).toISOString(),
    },
  ]

  const auth: AuthService = {
    signIn: () => Promise.resolve(),
    signUp: () => Promise.resolve({ status: 'signed_in' }),
    signOut: () => Promise.resolve(),
    requestPasswordReset: () => Promise.resolve(),
    updatePassword: () => Promise.resolve(),
    onChange: (callback) => {
      queueMicrotask(() => callback('INITIAL', ME))
      return () => undefined
    },
  }

  const access: AccessService = {
    getAccess: () =>
      wait({ isMember: !options.admin && !options.waiting, isAdmin: options.admin === true }),
  }

  const feed: FeedService = {
    listPosts: ({ filters }) =>
      wait({
        posts: posts.filter((post) => {
          const { category, authorId, search } = filters
          if (category?.type === 'update' && post.updateCategory !== category.category) return false
          if (category?.type === 'showing_off' && post.showingOffCategory !== category.category)
            return false
          if (
            (category?.type === 'poll' || category?.type === 'checkin') &&
            post.kind !== category.type
          )
            return false
          if (authorId && post.authorId !== authorId) return false
          return !search || post.body.toLowerCase().includes(search.toLowerCase())
        }),
        hasMore: false,
      }),
    getPost: ({ postId }) => {
      const post = posts.find((candidate) => candidate.id === postId)
      return post ? wait(post) : Promise.reject(new AppError('not_found'))
    },
    listReactions: ({ postIds }) =>
      wait(
        Object.fromEntries(
          posts
            .filter((post) => postIds.includes(post.id))
            .map((post) => [post.id, post.reactions]),
        ),
      ),
    setReaction: ({ postId, emoji, on }) => {
      posts = posts.map((post) =>
        post.id === postId
          ? {
              ...post,
              reactions: post.reactions.map((reaction) =>
                reaction.emoji === emoji
                  ? { ...reaction, mine: on, count: reaction.count + (on ? 1 : -1) }
                  : reaction,
              ),
            }
          : post,
      )
      return wait(undefined)
    },
    listComments: () => wait(comments),
    addComment: () => wait(undefined),
    deleteComment: () => wait(undefined),
    deletePost: ({ postId }) => {
      posts = posts.filter((post) => post.id !== postId)
      return wait(undefined)
    },
    editPost: ({ body }) => wait({ body, editedAt: new Date().toISOString() }),
    votePoll: ({ optionId }) => {
      posts = posts.map((post) =>
        post.poll
          ? {
              ...post,
              poll: post.poll.map((option) => ({
                ...option,
                voters: [
                  ...option.voters.filter((voter) => voter.userId !== ME.id),
                  ...(option.id === optionId ? [{ userId: ME.id, name: ME.displayName }] : []),
                ],
              })),
            }
          : post,
      )
      return wait(undefined)
    },
    signPhoto: () => wait(null),
  }

  const checkins: CheckinService = {
    listDailyCheckins: (_user, from, to) =>
      wait(daily.filter((row) => row.day >= from && row.day <= to)),
    listWorkoutPostDays: () => wait([]),
    listBodyCheckins: () => wait([...body]),
    listCheckedInToday: () =>
      wait([
        { userId: 'u-isha', displayName: 'Isha Nair', checkedIn: true },
        {
          userId: ME.id,
          displayName: ME.displayName,
          checkedIn: daily.some((r) => r.day === istDay()),
        },
        { userId: 'u-kabir', displayName: 'Kabir Shah', checkedIn: false },
        { userId: 'u-maya', displayName: 'Maya Iyer', checkedIn: true },
        { userId: 'u-rohan', displayName: 'Rohan Mehta', checkedIn: true },
      ]),
    saveDailyCheckin: (input) => {
      const row: DailyCheckin = {
        id: `d-${input.day}`,
        day: input.day,
        sleepHours: input.sleepHours,
        workout: input.workout,
        stepsK: input.stepsK,
      }
      daily.push(row)
      return wait(row)
    },
    saveBodyCheckin: (input) => {
      const row = { id: `b-${body.length}`, ...input }
      body.push(row)
      return wait(row)
    },
  }

  const live = (
    displayName: string,
    counts: [number, number, number],
    score: number,
  ): LiveMember => ({
    userId: `u-${displayName.split(' ')[0]!.toLowerCase()}`,
    displayName,
    sleepDays: counts[0],
    workoutDays: counts[1],
    stepsDays: counts[2],
    targetsHit: (counts[0] >= 7 ? 1 : 0) + (counts[1] >= 3 ? 1 : 0) + (counts[2] >= 3 ? 1 : 0),
    score,
  })
  const liveStandings = [
    live('Isha Nair', [4, 3, 3], 71),
    { ...live(ME.displayName, [3, 2, 1], 43), userId: ME.id },
    live('Kabir Shah', [2, 1, 0], 21),
    live('Maya Iyer', [4, 3, 2], 64),
    live('Rohan Mehta', [3, 3, 3], 76),
  ]

  const report: WeeklyReportService = {
    latestReport: () => wait(reports()[0] ?? null),
    liveStandings: () => wait(liveStandings),
  }
  const history: ReportHistoryService = { listOwnWeeks: () => wait(ownReportLines()) }

  const membership: MembershipService = {
    listWaiting: () =>
      wait(
        options.membership
          ? [
              {
                id: 'w1',
                displayName: 'Neel Kapoor',
                signedUpAt: new Date(Date.now() - 86_400_000).toISOString(),
                hasPendingProposal: false,
              },
            ]
          : [],
      ),
    listProposals: () =>
      wait(
        options.membership
          ? [
              {
                id: 'pr1',
                candidateName: 'Zoya Khan',
                proposerName: 'Rohan Mehta',
                status: 'pending' as const,
                yesCount: 2,
                noCount: 0,
                yesNeeded: 3,
                myVote: null,
                admittedDirectly: false,
              },
            ]
          : [],
      ),
    listPokeTargets: () => wait(pokeTargets()),
    poke: () => wait(undefined),
    listMembers: () =>
      wait([
        { id: 'u-isha', displayName: 'Isha Nair' },
        { id: 'u-kabir', displayName: 'Kabir Shah' },
        { id: 'u-maya', displayName: 'Maya Iyer' },
        { id: 'u-rohan', displayName: 'Rohan Mehta' },
        { id: ME.id, displayName: ME.displayName },
      ]),
    propose: () => wait(undefined),
    vote: () => wait('pending' as const),
    admit: () => wait(undefined),
    remove: () => wait(undefined),
  }

  const profile: ProfileService = {
    getProfile: (userId) =>
      wait({
        id: userId,
        displayName: ME.displayName,
        memberSince: '2026-10-05T09:00:00Z',
      }),
    updateDisplayName: () => wait(undefined),
  }

  const ratings: RatingsService = {
    getSummary: ({ postId }) =>
      wait({
        postId,
        ratedCount: 2,
        memberCount: 4,
        averages: { faceSkin: 4, hair: 3.5, presentation: 4.5 },
        overall: 4,
        mine: null,
        raters: [
          { displayName: 'Isha Nair', faceSkin: 4, hair: 4, presentation: 5 },
          { displayName: 'Maya Iyer', faceSkin: 4, hair: 3, presentation: 4 },
        ],
      }),
    getSummaries: ({ postIds }) =>
      wait(
        postIds.map((postId) => ({
          postId,
          ratedCount: 2,
          memberCount: 4,
          averages: { faceSkin: 4, hair: 3.5, presentation: 4.5 },
          overall: 4,
          mine: null,
          raters: [
            { displayName: 'Isha Nair', faceSkin: 4, hair: 4, presentation: 5 },
            { displayName: 'Maya Iyer', faceSkin: 4, hair: 3, presentation: 4 },
          ],
        })),
      ),
    ratePost: () => wait(undefined),
    listPending: () =>
      wait([{ postId: 'p3', authorName: 'Kabir Shah', createdAt: new Date().toISOString() }]),
  }

  let readAt: string | null = null
  const notification: NotificationService = {
    listNotifications: () =>
      wait(notifications().map((n) => (readAt && !n.readAt ? { ...n, readAt } : n))),
    countUnread: () => wait(readAt ? 0 : 4),
    markAllRead: () => {
      readAt = new Date().toISOString()
      return wait(undefined)
    },
    markRead: () => wait(undefined),
    getPreferences: () => wait({ activity: true, nudges: true }),
    savePreferences: () => wait(undefined),
  }

  const push: PushService = {
    currentEndpoint: () => wait(null),
    enable: () => wait(undefined),
    disable: () => wait(undefined),
  }

  const composer: ComposerService = {
    createPost: () => wait(undefined),
    createPoll: () => wait(undefined),
  }

  const data = ghostData()
  const ghost: GhostService = {
    listMembers: () => wait(data.members),
    listWaiting: () => wait(data.waiting),
    listRecentPosts: () => wait(data.posts),
    listOverview: () => wait(data.overview),
    listMissedWeeks: () => wait(data.missedWeeks),
    listActions: () => wait(data.actions),
    admit: () => wait(undefined),
    remove: () => wait(undefined),
    deletePost: () => wait(undefined),
    publishMissedReport: () => wait(true),
  }

  const home: HomeService = {
    counts: () =>
      wait({
        waiting: options.membership ? 1 : 0,
        openVotes: options.membership ? 1 : 0,
        pendingRatings: 1,
        unreadNotifications: readAt ? 0 : 2,
      }),
  }

  let goal = options.noGoal ? null : sampleGoal()
  let photos = progressPhotos()
  const progress: ProgressService = {
    getGoal: () => wait(goal),
    saveGoal: (input) => {
      goal = { kind: input.kind, target: input.target, startsOn: istDay(), endsOn: input.endsOn }
      return wait(goal)
    },
    deleteGoal: () => {
      goal = null
      return wait(undefined)
    },
    listCircleGoals: () => wait(circleGoals()),
    listPhotos: () => wait([...photos]),
    addPhoto: () => wait(photos[0] ?? { id: 'ph0', weekStart: istDay(), path: '', url: null }),
    deletePhoto: (photoId) => {
      photos = photos.filter((photo) => photo.id !== photoId)
      return wait(undefined)
    },
    listReceivedRatings: () => wait(receivedRatings()),
    exportMyData: () =>
      wait({
        json: `${JSON.stringify({ sample: true }, null, 2)}\n`,
        checkins: daily.map((row) => ({
          day: row.day,
          sleepHours: row.sleepHours,
          workout: row.workout,
          stepsK: row.stepsK,
        })),
      }),
  }

  return {
    auth,
    access,
    feed,
    checkins,
    report,
    history,
    membership,
    profile,
    ratings,
    notification,
    push,
    composer,
    ghost,
    home,
    progress,
  }
}
