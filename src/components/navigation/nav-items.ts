import { CircleUser, House, TrendingUp, Users, type LucideIcon } from 'lucide-react'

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
  { to: '/group', label: 'Group', icon: Users },
  { to: '/profile', label: 'Profile', icon: CircleUser },
]
