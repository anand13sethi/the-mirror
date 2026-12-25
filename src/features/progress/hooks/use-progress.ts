import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import type { NewGoal } from '../types'
import { useProgressService } from './progress-service-context'

/**
 * Query keys for this feature, scoped by user id so nothing carries over between people. None of
 * them is stored on the device (see `persist.ts`): goals, photo links and ratings are read fresh.
 */
export const progressKeys = {
  all: (userId: string | null) => ['progress', userId] as const,
  goal: (userId: string | null) => [...progressKeys.all(userId), 'goal'] as const,
  circleGoals: (userId: string | null, today: string) =>
    [...progressKeys.all(userId), 'circle-goals', today] as const,
  photos: (userId: string | null) => [...progressKeys.all(userId), 'photos'] as const,
  ratings: (userId: string | null) => [...progressKeys.all(userId), 'ratings'] as const,
}

// Queries only run once a user is known (`enabled`), so this is a guard for the type checker.
function ownerOf(userId: string | null): string {
  if (userId === null) throw new Error('No signed-in user.')
  return userId
}

/** The caller's own goal, or null when there is none. */
export function useGoal(enabled: boolean) {
  const { user } = useAuth()
  const service = useProgressService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: progressKeys.goal(userId),
    queryFn: () => service.getGoal(ownerOf(userId)),
    enabled: enabled && userId !== null,
  })
}

/** The habit goals other members have that have not ended. */
export function useCircleGoals(enabled: boolean, today: string) {
  const { user } = useAuth()
  const service = useProgressService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: progressKeys.circleGoals(userId, today),
    queryFn: () => service.listCircleGoals(ownerOf(userId), today),
    enabled: enabled && userId !== null,
  })
}

/** Sets the goal and reads the goal lists again. */
export function useSaveGoal() {
  const { user } = useAuth()
  const service = useProgressService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (input: Omit<NewGoal, 'userId'>) =>
      service.saveGoal({ ...input, userId: ownerOf(userId) }),
    onSettled: () => queryClient.invalidateQueries({ queryKey: progressKeys.all(userId) }),
  })
}

/** Removes the goal and reads the goal lists again. */
export function useDeleteGoal() {
  const { user } = useAuth()
  const service = useProgressService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: () => service.deleteGoal(ownerOf(userId)),
    onSettled: () => queryClient.invalidateQueries({ queryKey: progressKeys.all(userId) }),
  })
}

/** The caller's own progress photos, newest week first, with short-lived links. */
export function useProgressPhotos(enabled: boolean) {
  const { user } = useAuth()
  const service = useProgressService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: progressKeys.photos(userId),
    queryFn: () => service.listPhotos(ownerOf(userId)),
    enabled: enabled && userId !== null,
  })
}

/** Adds a photo for this week. */
export function useAddProgressPhoto() {
  const { user } = useAuth()
  const service = useProgressService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (file: File) => service.addPhoto(ownerOf(userId), file),
    onSettled: () => queryClient.invalidateQueries({ queryKey: progressKeys.photos(userId) }),
  })
}

/** Removes a photo. */
export function useDeleteProgressPhoto() {
  const { user } = useAuth()
  const service = useProgressService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: (photoId: string) => service.deletePhoto(photoId),
    onSettled: () => queryClient.invalidateQueries({ queryKey: progressKeys.photos(userId) }),
  })
}

/** The averages of the caller's own rated posts, oldest first. */
export function useReceivedRatings(enabled: boolean) {
  const { user } = useAuth()
  const service = useProgressService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: progressKeys.ratings(userId),
    queryFn: () => service.listReceivedRatings(),
    enabled: enabled && userId !== null,
  })
}

/** Builds the export on request. Nothing is read until the person asks. */
export function useExportMyData() {
  const service = useProgressService()
  return useMutation({ mutationFn: () => service.exportMyData() })
}
