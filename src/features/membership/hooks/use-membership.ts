import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useAuth } from '@/features/auth'
import { homeKeys } from '@/features/home'
import { CIRCLE_STALE_MS } from '@/lib/query/stale-times'
import type { MembershipAction } from '../types'
import { useMembershipService } from './membership-service-context'

/** Query keys for this feature, scoped by user id so nothing carries over between people. */
export const membershipKeys = {
  all: (userId: string | null) => ['membership', userId] as const,
  waiting: (userId: string | null) => [...membershipKeys.all(userId), 'waiting'] as const,
  proposals: (userId: string | null) => [...membershipKeys.all(userId), 'proposals'] as const,
  members: (userId: string | null) => [...membershipKeys.all(userId), 'members'] as const,
  pokeTargets: (userId: string | null) => [...membershipKeys.all(userId), 'poke-targets'] as const,
}

/**
 * The three reads share one rule: nothing runs unless the caller says it may. They only change
 * when someone acts in the circle (which invalidates them), so they stay fresh for a few minutes.
 */
function useMembershipQuery<T>(
  enabled: boolean,
  key: (userId: string | null) => readonly unknown[],
  read: (service: ReturnType<typeof useMembershipService>) => Promise<T>,
) {
  const { user } = useAuth()
  const service = useMembershipService()
  const userId = user?.id ?? null
  return useQuery({
    queryKey: key(userId),
    staleTime: CIRCLE_STALE_MS,
    queryFn: () => read(service),
    enabled: enabled && userId !== null,
  })
}

export function useWaitingAccounts(enabled: boolean) {
  return useMembershipQuery(enabled, membershipKeys.waiting, (s) => s.listWaiting())
}

export function useProposals(enabled: boolean) {
  return useMembershipQuery(enabled, membershipKeys.proposals, (s) => s.listProposals())
}

export function useMembers(enabled: boolean) {
  return useMembershipQuery(enabled, membershipKeys.members, (s) => s.listMembers())
}

export function usePokeTargets(enabled: boolean) {
  return useMembershipQuery(enabled, membershipKeys.pokeTargets, (s) => s.listPokeTargets())
}

/**
 * Proposing, voting, the Ghost's admit and remove, and a member's poke, as one mutation so the card has a single
 * pending state and a single error to show. Whatever happens, the lists are read again.
 */
export function useMembershipAction() {
  const { user } = useAuth()
  const service = useMembershipService()
  const queryClient = useQueryClient()
  const userId = user?.id ?? null
  return useMutation({
    mutationFn: async (action: MembershipAction) => {
      switch (action.type) {
        case 'propose':
          return service.propose(action.candidateId)
        case 'vote':
          await service.vote(action.proposalId, action.yes)
          return
        case 'admit':
          return service.admit(action.userId)
        case 'remove':
          return service.remove(action.userId)
        case 'poke':
          return service.poke(action.targetId)
      }
    },
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: membershipKeys.all(userId) }),
        queryClient.invalidateQueries({ queryKey: homeKeys.all(userId) }),
      ]),
  })
}
