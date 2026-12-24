import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { addDays, istWeekStart } from '../ist'
import type { BodyCheckin, DailyCheckin, NewBodyCheckin, NewDailyCheckin } from '../types'
import { useCheckinService } from './checkin-service-context'
import { PERSIST_MAX_AGE_MS } from '@/lib/query/persist'
import { OWN_CHECKINS_STALE_MS } from '@/lib/query/stale-times'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const checkinKeys = {
  all: (userId: string | null) => ['checkins', userId] as const,
  daily: (userId: string | null, weekStart: string) =>
    [...checkinKeys.all(userId), 'daily', weekStart] as const,
  workoutDays: (userId: string | null, weekStart: string) =>
    [...checkinKeys.all(userId), 'workout-days', weekStart] as const,
  // Not stored on the device (see `persist.ts`): a long range is read again on a new visit.
  workoutRange: (userId: string | null, from: string, to: string) =>
    [...checkinKeys.all(userId), 'workout-range', from, to] as const,
  body: (userId: string | null) => [...checkinKeys.all(userId), 'body'] as const,
  history: (userId: string | null, from: string, to: string) =>
    [...checkinKeys.all(userId), 'history', from, to] as const,
  checkedInToday: (userId: string | null, day: string) =>
    [...checkinKeys.all(userId), 'checked-in-today', day] as const,
}

// Queries only run once a user is known (`enabled`), so this is a guard for the type checker.
function ownerOf(userId: string | null): string {
  if (userId === null) throw new Error('No signed-in user.')
  return userId
}

/** The caller's own daily check-ins for the IST week that starts on `weekStart`. */
export function useDailyCheckins(enabled: boolean, weekStart: string) {
  const { user } = useAuth()
  const service = useCheckinService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: checkinKeys.daily(userId, weekStart),
    gcTime: PERSIST_MAX_AGE_MS,
    staleTime: OWN_CHECKINS_STALE_MS,
    queryFn: () => service.listDailyCheckins(ownerOf(userId), weekStart, addDays(weekStart, 6)),
    enabled: enabled && userId !== null,
  })
}

/** The IST days in that week on which the caller posted a workout update. */
export function useWorkoutPostDays(enabled: boolean, weekStart: string) {
  const { user } = useAuth()
  const service = useCheckinService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: checkinKeys.workoutDays(userId, weekStart),
    gcTime: PERSIST_MAX_AGE_MS,
    staleTime: OWN_CHECKINS_STALE_MS,
    queryFn: () => service.listWorkoutPostDays(ownerOf(userId), weekStart, addDays(weekStart, 6)),
    enabled: enabled && userId !== null,
  })
}

/** The IST days from `from` to `to` (inclusive) on which the caller posted a workout update. */
export function useWorkoutPostDaysInRange(enabled: boolean, from: string, to: string) {
  const { user } = useAuth()
  const service = useCheckinService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: checkinKeys.workoutRange(userId, from, to),
    queryFn: () => service.listWorkoutPostDays(ownerOf(userId), from, to),
    enabled: enabled && userId !== null,
  })
}

/**
 * The caller's own daily check-ins whose day is from `from` to `to` (both inclusive, `YYYY-MM-DD`).
 * Used for the check-in history; the service reads only the caller's rows.
 */
export function useDailyCheckinHistory(enabled: boolean, from: string, to: string) {
  const { user } = useAuth()
  const service = useCheckinService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: checkinKeys.history(userId, from, to),
    staleTime: OWN_CHECKINS_STALE_MS,
    queryFn: () => service.listDailyCheckins(ownerOf(userId), from, to),
    enabled: enabled && userId !== null,
  })
}

/** The caller's own body check-ins, baseline included. */
export function useBodyCheckins(enabled: boolean) {
  const { user } = useAuth()
  const service = useCheckinService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: checkinKeys.body(userId),
    staleTime: OWN_CHECKINS_STALE_MS,
    queryFn: () => service.listBodyCheckins(ownerOf(userId)),
    enabled: enabled && userId !== null,
  })
}

/**
 * Which members have saved today's check-in: a name and a yes or no, no values. Short-lived, so the
 * row catches up when someone else checks in. Members and the Ghost may read it.
 */
export function useCheckedInToday(enabled: boolean, day: string) {
  const { user } = useAuth()
  const service = useCheckinService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: checkinKeys.checkedInToday(userId, day),
    queryFn: () => service.listCheckedInToday(),
    enabled: enabled && userId !== null,
  })
}

/**
 * Saves today's check-in. On success the saved row goes straight into the cache, so the screen
 * shows it as saved at once and cannot offer a second save. The lists are read again afterwards
 * in every case, so a refused save also shows what the database really holds.
 */
export function useSaveDailyCheckin() {
  const { user } = useAuth()
  const service = useCheckinService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (input: NewDailyCheckin) => service.saveDailyCheckin(input),
    onSuccess: (saved) => {
      const weekStart = istWeekStart(saved.day)
      queryClient.setQueryData<DailyCheckin[]>(checkinKeys.daily(userId, weekStart), (rows) => [
        ...(rows ?? []).filter((row) => row.day !== saved.day),
        saved,
      ])
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: checkinKeys.all(userId) }),
  })
}

/** Saves the baseline or this week's body check-in, and adds it to the cached list. */
export function useSaveBodyCheckin() {
  const { user } = useAuth()
  const service = useCheckinService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (input: NewBodyCheckin) => service.saveBodyCheckin(input),
    onSuccess: (saved) => {
      queryClient.setQueryData<BodyCheckin[]>(checkinKeys.body(userId), (rows) => [
        ...(rows ?? []),
        saved,
      ])
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: checkinKeys.all(userId) }),
  })
}
