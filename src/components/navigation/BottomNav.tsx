import { NavLink } from 'react-router'
import { NAV_ITEMS } from '@/components/navigation/nav-items'
import { cn } from '@/lib/utils'

/** Phone navigation (below the `sm` breakpoint). Sidebar takes over from there. */
export function BottomNav() {
  return (
    <nav
      aria-label="Primary (mobile)"
      className="fixed inset-x-0 bottom-0 z-(--z-mobile-nav) flex justify-around border-t border-border bg-card/96 px-1 pt-2 pb-[calc(8px+env(safe-area-inset-bottom))] backdrop-blur-md sm:hidden"
    >
      {NAV_ITEMS.map(({ to, label, shortLabel, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'grid min-h-11 min-w-[55px] justify-items-center gap-[3px] rounded-lg px-2 py-1 text-[10px] text-muted-foreground outline-offset-2 outline-ring focus-visible:outline-2 focus-visible:outline-solid',
              isActive && 'bg-accent font-extrabold text-accent-foreground',
            )
          }
        >
          <Icon className="size-[18px]" />
          {shortLabel ?? label}
        </NavLink>
      ))}
    </nav>
  )
}
