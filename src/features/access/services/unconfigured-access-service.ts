import { AppError } from '@/lib/errors'
import type { AccessService } from './access-service'

/** Used when Supabase is not configured. The gate is skipped in that case, so this is a backstop. */
export const unconfiguredAccessService: AccessService = {
  getAccess: () => Promise.reject(new AppError('unconfigured')),
}
