import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { ProfileService } from './profile-service'

/** Shown when the database rejects a name (its check: 1 to 40 characters, already trimmed). */
export const NAME_REJECTED_MESSAGE =
  'Use 1 to 40 characters, with no blank space at the start or end.'

// Postgres `check_violation`: the display name check on `profiles` failed.
const CHECK_VIOLATION = '23514'

function isCheckViolation(error: unknown): boolean {
  return (
    typeof error === 'object' && error !== null && 'code' in error && error.code === CHECK_VIOLATION
  )
}

export const supabaseProfileService: ProfileService = {
  async getProfile(userId) {
    try {
      const { data, error } = await getSupabase()
        .from('profiles')
        .select('id, display_name')
        .eq('id', userId)
        .maybeSingle()
      if (error) throw error
      if (!data) throw new AppError('not_found')
      // The join date lives on the membership row (members can read memberships). Anyone who is not
      // a member has no row, so their date is simply absent.
      const membership = await getSupabase()
        .from('memberships')
        .select('joined_at')
        .eq('user_id', userId)
        .maybeSingle()
      if (membership.error) throw membership.error
      return {
        id: data.id,
        displayName: data.display_name,
        memberSince: membership.data?.joined_at ?? null,
      }
    } catch (error) {
      throw toAppError(error)
    }
  },

  async updateDisplayName(userId, displayName) {
    try {
      const { data, error } = await getSupabase()
        .from('profiles')
        .update({ display_name: displayName })
        .eq('id', userId)
        .select('id')
      if (error) throw error
      // Row level security silently matches no row for anyone but the owner.
      if (!data || data.length === 0) throw new AppError('not_found')
    } catch (error) {
      if (isCheckViolation(error)) {
        throw new AppError('validation', { message: NAME_REJECTED_MESSAGE, cause: error })
      }
      throw toAppError(error)
    }
  },
}
