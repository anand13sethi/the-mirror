import { vi } from 'vitest'
import type {
  CircleGoal,
  ExportCheckin,
  Goal,
  ProgressPhoto,
  ProgressService,
  ReceivedRating,
} from '@/features/progress'

type Data = {
  goal?: Goal | null
  circleGoals?: CircleGoal[]
  photos?: ProgressPhoto[]
  ratings?: ReceivedRating[]
  checkins?: ExportCheckin[]
  /** The day a saved goal starts on. */
  today?: string
}

/**
 * A controllable ProgressService for tests. It is stateful: a saved goal or photo is what later
 * reads return, as the database would. Every call is a spy.
 */
export function fakeProgressService({
  goal = null,
  circleGoals = [],
  photos = [],
  ratings = [],
  checkins = [],
  today = '2026-12-14',
}: Data = {}) {
  let ownGoal = goal
  const ownPhotos = [...photos]

  return {
    getGoal: vi.fn<ProgressService['getGoal']>(() => Promise.resolve(ownGoal)),
    saveGoal: vi.fn<ProgressService['saveGoal']>((input) => {
      ownGoal = { kind: input.kind, target: input.target, startsOn: today, endsOn: input.endsOn }
      return Promise.resolve(ownGoal)
    }),
    deleteGoal: vi.fn<ProgressService['deleteGoal']>(() => {
      ownGoal = null
      return Promise.resolve()
    }),
    listCircleGoals: vi.fn<ProgressService['listCircleGoals']>(() =>
      Promise.resolve([...circleGoals]),
    ),
    listPhotos: vi.fn<ProgressService['listPhotos']>(() => Promise.resolve([...ownPhotos])),
    addPhoto: vi.fn<ProgressService['addPhoto']>((_userId, file) => {
      const photo: ProgressPhoto = {
        id: `photo-${ownPhotos.length + 1}`,
        weekStart: '2026-12-14',
        path: `me/${file.name}`,
        url: `https://photos.example.test/${file.name}`,
      }
      ownPhotos.unshift(photo)
      return Promise.resolve(photo)
    }),
    deletePhoto: vi.fn<ProgressService['deletePhoto']>((photoId) => {
      const index = ownPhotos.findIndex((photo) => photo.id === photoId)
      if (index >= 0) ownPhotos.splice(index, 1)
      return Promise.resolve()
    }),
    listReceivedRatings: vi.fn<ProgressService['listReceivedRatings']>(() =>
      Promise.resolve([...ratings]),
    ),
    exportMyData: vi.fn<ProgressService['exportMyData']>(() =>
      Promise.resolve({
        json: `${JSON.stringify({ daily_checkins: checkins }, null, 2)}\n`,
        checkins: [...checkins],
      }),
    ),
  }
}
