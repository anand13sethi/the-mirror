import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'

/**
 * Who may read membership data. Both the sheet and the notice on Home ask this first, so nothing is
 * read for someone who is not in the group, or when there is no backend. The database still
 * decides who may do what; this only avoids pointless reads.
 */
export function useMembershipGate() {
  const { status, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  return {
    isConfigured,
    access,
    role,
    allowed,
    isAdmin: role?.isAdmin === true,
    isMember: role?.isMember === true,
  }
}
