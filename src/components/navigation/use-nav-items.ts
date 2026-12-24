import { useAccess } from '@/features/access'
import { ADMIN_NAV_ITEMS, NAV_ITEMS, type NavItem } from './nav-items'

/** The primary destinations for this person's role. Only a confirmed admin gets the Ghost's list. */
export function useNavItems(): readonly NavItem[] {
  return useAccess().data?.isAdmin === true ? ADMIN_NAV_ITEMS : NAV_ITEMS
}
