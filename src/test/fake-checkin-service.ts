import { vi } from 'vitest'
import type {
  BodyCheckin,
  CheckedInMember,
  CheckinService,
  DailyCheckin,
} from '@/features/checkins'

type Data = {
  daily?: DailyCheckin[]
  workoutDays?: string[]
  body?: BodyCheckin[]
  checkedIn?: CheckedInMember[]
}

/**
 * A controllable CheckinService for tests. It is stateful: a save is added to the rows that later
 * reads return, so a refetch after a save shows it, as the database would. Every call is a spy.
 */
export function fakeCheckinService({
  daily = [],
  workoutDays = [],
  body = [],
  checkedIn = [],
}: Data = {}) {
  const dailyRows = [...daily]
  const bodyRows = [...body]

  return {
    listDailyCheckins: vi.fn<CheckinService['listDailyCheckins']>((_userId, from, to) =>
      Promise.resolve(dailyRows.filter((row) => row.day >= from && row.day <= to)),
    ),
    listWorkoutPostDays: vi.fn<CheckinService['listWorkoutPostDays']>((_userId, from, to) =>
      Promise.resolve(workoutDays.filter((day) => day >= from && day <= to)),
    ),
    listBodyCheckins: vi.fn<CheckinService['listBodyCheckins']>(() =>
      Promise.resolve([...bodyRows]),
    ),
    listCheckedInToday: vi.fn<CheckinService['listCheckedInToday']>(() =>
      Promise.resolve([...checkedIn]),
    ),
    saveDailyCheckin: vi.fn<CheckinService['saveDailyCheckin']>((input) => {
      const row: DailyCheckin = {
        id: `daily-${dailyRows.length + 1}`,
        day: input.day,
        sleepHours: input.sleepHours,
        workout: input.workout,
        stepsK: input.stepsK,
      }
      dailyRows.push(row)
      return Promise.resolve(row)
    }),
    saveBodyCheckin: vi.fn<CheckinService['saveBodyCheckin']>((input) => {
      const row: BodyCheckin = {
        id: `body-${bodyRows.length + 1}`,
        weekStart: input.weekStart,
        isJoin: input.isJoin,
        weightKg: input.weightKg,
        waistCm: input.waistCm,
        bodyFatPct: input.bodyFatPct,
      }
      bodyRows.push(row)
      return Promise.resolve(row)
    }),
  }
}
