import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type PageHeaderProps = {
  title: string
  eyebrow?: string
  subtitle?: string
  /** Right-hand slot, e.g. a button or status. */
  actions?: ReactNode
  className?: string
}

/** The editorial page opening: serif title, one quiet line under it. */
export function PageHeader({ title, eyebrow, subtitle, actions, className }: PageHeaderProps) {
  return (
    <div className={cn('mb-7 flex items-end justify-between gap-5 sm:mb-9', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-1 eyebrow">{eyebrow}</div>}
        <h1>{title}</h1>
        {subtitle && <p className="subtitle max-w-[52ch] text-[15px]">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}
