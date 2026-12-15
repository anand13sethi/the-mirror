import { CircleUser, House, Plus, TrendingUp, type LucideIcon } from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  /** Shorter label for the bottom nav, when it differs from the sidebar's. */
  shortLabel?: string
  icon: LucideIcon
}

/** The one list of primary destinations; Sidebar and BottomNav both render it. */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/progress', label: 'My Progress', shortLabel: 'Progress', icon: TrendingUp },
  // Opens the composer. It takes the slot the Group tab had.
  { to: '/update', label: 'Update', icon: Plus },
  { to: '/profile', label: 'Profile', icon: CircleUser },
]
