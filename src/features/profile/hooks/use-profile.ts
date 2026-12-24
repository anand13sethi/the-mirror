import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { AppError } from '@/lib/errors'
import { useProfileService } from './profile-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const profileKeys = {
  all: (userId: string | null) => ['profile', userId] as const,
  me: (userId: string | null) => [...profileKeys.all(userId), 'me'] as const,
}

/** The signed-in person's own profile. Nothing runs until someone is signed in. */
export function useProfile() {
  const { user, status, isConfigured } = useAuth()
  const service = useProfileService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: profileKeys.me(userId),
    queryFn: () => {
      if (userId === null) throw new AppError('auth')
      return service.getProfile(userId)
    },
    enabled: isConfigured && status === 'authenticated' && userId !== null,
  })
}

/**
 * The name to show for the signed-in person: the profile's, so a rename shows at once, and the
 * name they signed up with until the profile has loaded.
 */
export function useDisplayName(): string | undefined {
  const { user } = useAuth()
  const profile = useProfile()
  return profile.data?.displayName ?? user?.displayName
}

/** Saves the display name, then reads the profile again. */
export function useUpdateDisplayName() {
  const { user } = useAuth()
  const service = useProfileService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: async (displayName: string) => {
      if (userId === null) throw new AppError('auth')
      await service.updateDisplayName(userId, displayName)
    },
    onSettled: () => queryClient.invalidateQueries({ queryKey: profileKeys.all(userId) }),
  })
}
