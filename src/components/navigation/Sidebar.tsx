import { NavLink } from 'react-router'
import { BrandLockup } from '@/components/layout/BrandMark'
import { BRAND } from '@/components/layout/brand'
import { useNavItems } from '@/components/navigation/use-nav-items'
import { cn } from '@/lib/utils'

/** The dark side rail, desktop only (901px and up). Below that, the pill footer takes over. */
export function Sidebar() {
  const navItems = useNavItems()
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col bg-sidebar px-5 py-8 text-sidebar-accent-foreground md:flex">
      <div className="px-2">
        <BrandLockup />
        <p className="mt-2 pl-[38px] text-[12px]/[1.4] text-sidebar-muted-foreground">
          {BRAND.tagline}
        </p>
      </div>
      <nav aria-label="Primary" className="mt-12 grid gap-1">
        {navItems.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex min-h-11 items-center gap-3 rounded-md border-l border-transparent px-3 text-[14px] font-medium text-sidebar-foreground outline-offset-2 outline-sidebar-ring transition-colors hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-solid',
                isActive &&
                  'border-sidebar-primary bg-sidebar-accent/60 text-sidebar-accent-foreground',
              )
            }
          >
            <Icon aria-hidden="true" className="size-[18px]" strokeWidth={1.75} />
            {label}
          </NavLink>
        ))}
      </nav>
      <p className="mt-auto px-2 text-[12px]/[1.5] text-sidebar-footer-foreground">
        Private by design. Competitive by choice.
      </p>
    </aside>
  )
}
