import { AppError } from '@/lib/errors'
import type { HomeService } from './home-service'

/** Used when Supabase is not configured. Home does not call it; this is a backstop. */
export const unconfiguredHomeService: HomeService = {
  counts: () => Promise.reject(new AppError('unconfigured')),
}
