import { AppError, toAppError } from '@/lib/errors'
import { getSupabase } from '@/lib/supabase/client'
import type { HomeService } from './home-service'

/** One call to `home_counts()`, which is security definer and checks the caller itself. */
export const supabaseHomeService: HomeService = {
  async counts() {
    try {
      const { data, error } = await getSupabase().rpc('home_counts')
      if (error) throw error
      const row = data?.[0]
      if (!row) throw new AppError('unknown', { cause: new Error('home_counts returned no row') })
      return {
        waiting: row.waiting_count,
        openVotes: row.open_vote_count,
        pendingRatings: row.pending_rating_count,
        unreadNotifications: row.unread_count,
      }
    } catch (error) {
      throw toAppError(error)
    }
  },
}
