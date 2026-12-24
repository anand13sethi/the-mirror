import { useGroupAccess } from '@/features/access'

/**
 * Who may read membership data. Both the sheet and the notice on Home ask this first, so nothing is
 * read for someone who is not in the group, or when there is no backend. The database still
 * decides who may do what; this only avoids pointless reads.
 */
export function useMembershipGate() {
  return useGroupAccess()
}
