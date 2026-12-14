import { CircleDashed } from 'lucide-react'
import { NavLink } from 'react-router'
import { BrandMark } from '@/components/layout/BrandMark'
import { BRAND } from '@/components/layout/brand'
import { NAV_ITEMS } from '@/components/navigation/nav-items'
import { cn } from '@/lib/utils'

/** Dark side navigation. Hidden on phones, where BottomNav takes over. */
export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh flex-col gap-7 bg-sidebar px-[18px] py-7 text-sidebar-accent-foreground sm:flex">
      <div className="flex items-center gap-[11px] px-2.5">
        <BrandMark />
        <div>
          <strong className="text-[13px] tracking-[0.08em]">{BRAND.name}</strong>
          <small className="mt-0.5 block text-[11px] text-sidebar-muted-foreground">
            {BRAND.tagline}
          </small>
        </div>
      </div>
      <nav aria-label="Primary" className="grid gap-[7px]">
        {NAV_ITEMS.map(({ to, label, icon: Icon }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-[13px] py-3 font-semibold text-sidebar-foreground outline-offset-2 outline-sidebar-ring hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:outline-2 focus-visible:outline-solid',
                isActive && 'bg-sidebar-accent text-sidebar-accent-foreground',
              )
            }
          >
            {/* 24.65px = the wireframe's 17px icon glyph at line-height 1.45 */}
            <span className="grid h-[24.65px] w-5 shrink-0 place-items-center">
              <Icon className="size-[17px]" />
            </span>
            {label}
          </NavLink>
        ))}
      </nav>
      <div className="mt-auto border-t border-sidebar-border px-2.5 pt-[17px] text-[12px] text-sidebar-footer-foreground">
        <p>Private by design. Competitive by choice.</p>
        <p className="mt-[17.4px] flex items-center gap-[7px] text-[10px] tracking-[0.1em] text-sidebar-label-foreground uppercase">
          <CircleDashed className="size-[11px] shrink-0" />
          The Ghost console is separate
        </p>
      </div>
    </aside>
  )
}
