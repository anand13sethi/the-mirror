import { AppError } from '@/lib/errors'
import type { ComposerService } from './composer-service'

/** Used when Supabase is not configured. The composer does not call it; this is a backstop. */
export const unconfiguredComposerService: ComposerService = {
  createPost: () => Promise.reject(new AppError('unconfigured')),
  createPoll: () => Promise.reject(new AppError('unconfigured')),
}
