import { isSupabaseConfigured } from '@/config/env'
import type { MembershipService } from './membership-service'
import { supabaseMembershipService } from './supabase-membership-service'
import { unconfiguredMembershipService } from './unconfigured-membership-service'

export type { MembershipService } from './membership-service'

/** The service the app uses: real when Supabase is configured, inert otherwise. */
export const membershipService: MembershipService = isSupabaseConfigured
  ? supabaseMembershipService
  : unconfiguredMembershipService
