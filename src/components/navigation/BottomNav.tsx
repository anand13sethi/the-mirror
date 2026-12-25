import { NavLink } from 'react-router'
import { useNavItems } from '@/components/navigation/use-nav-items'
import { cn } from '@/lib/utils'

/**
 * The floating pill footer, below the desktop breakpoint (phone and tablet). Four equal items (three for the Ghost); the
 * active one is shown by colour and a small dot, never by size. `NavLink` sets `aria-current` on it.
 * Every item is at least 44px square and the pill clears the home-indicator inset.
 */
export function BottomNav() {
  const navItems = useNavItems()
  return (
    <nav
      aria-label="Primary (mobile)"
      className="fixed inset-x-0 bottom-0 z-(--z-mobile-nav) mx-auto mb-[calc(var(--pill-nav-gap)+env(safe-area-inset-bottom))] flex h-(--pill-nav-height) w-[min(calc(100%-34px),var(--pill-nav-width))] items-center justify-around rounded-pill bg-ink/95 px-1.5 shadow-float backdrop-blur-md md:hidden"
    >
      {navItems.map(({ to, label, icon: Icon }) => (
        <NavLink
          key={to}
          to={to}
          className={({ isActive }) =>
            cn(
              'relative grid min-h-11 min-w-11 flex-1 place-items-center content-center gap-0.5 rounded-pill pb-1 text-[11px]/none font-medium text-sidebar-muted-foreground outline-offset-1 outline-sidebar-ring transition-colors hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-solid',
              isActive &&
                "text-sidebar-accent-foreground after:absolute after:bottom-[3px] after:size-1 after:rounded-full after:bg-brass after:content-['']",
            )
          }
        >
          <Icon aria-hidden="true" className="size-[19px]" strokeWidth={1.75} />
          {label}
        </NavLink>
      ))}
    </nav>
  )
}
