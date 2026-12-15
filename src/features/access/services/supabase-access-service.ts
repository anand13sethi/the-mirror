import { toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { AccessService } from './access-service'

/**
 * Asks the database through its two `security definer` functions. A signed-in non-member can read
 * only their own profile ([D-10]), so these calls are the way to learn membership: they read
 * nothing but the caller's own rows and return a boolean each.
 */
export const supabaseAccessService: AccessService = {
  async getAccess() {
    try {
      const supabase = getSupabase()
      const [member, admin] = await Promise.all([
        supabase.rpc('is_member'),
        supabase.rpc('is_admin'),
      ])
      if (member.error) throw member.error
      if (admin.error) throw admin.error
      // Anything but a literal `true` is "no": the gate fails closed.
      return { isMember: member.data === true, isAdmin: admin.data === true }
    } catch (error) {
      throw toAppError(error)
    }
  },
}
