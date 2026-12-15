import { CircleUser, House, SquarePen, TrendingUp, type LucideIcon } from 'lucide-react'

export type NavItem = {
  to: string
  label: string
  icon: LucideIcon
}

/**
 * The one list of primary destinations; Sidebar and the pill footer both render it. All four have
 * equal weight: Update is an ordinary item, not a call to action.
 */
export const NAV_ITEMS: readonly NavItem[] = [
  { to: '/home', label: 'Home', icon: House },
  { to: '/progress', label: 'Progress', icon: TrendingUp },
  { to: '/update', label: 'Update', icon: SquarePen },
  { to: '/profile', label: 'Profile', icon: CircleUser },
]
