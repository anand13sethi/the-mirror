import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type PageHeaderProps = {
  title: string
  eyebrow?: string
  subtitle?: string
  /** Right-hand slot, e.g. a status badge. */
  actions?: ReactNode
  className?: string
}

export function PageHeader({ title, eyebrow, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div
      className={cn(
        'mb-[25px] flex items-center justify-between gap-[18px] sm:items-start',
        className,
      )}
    >
      <div>
        {eyebrow && <div className="eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p className="subtitle">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}
