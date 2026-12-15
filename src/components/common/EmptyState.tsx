import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type EmptyStateProps = {
  title: string
  /** Heading element for the title; pick the level that fits the page outline. */
  as?: 'h1' | 'h2' | 'h3'
  description?: string
  icon?: LucideIcon
  /** Optional call to action, e.g. a <Button>. */
  action?: ReactNode
  className?: string
}

export function EmptyState({
  title,
  as: Heading = 'h3',
  description,
  icon: Icon,
  action,
  className,
}: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-4 py-10 text-center', className)}>
      {Icon && (
        <span
          aria-hidden="true"
          className="mb-3 grid size-12 place-items-center rounded-full bg-soft text-accent-foreground"
        >
          <Icon className="size-5" />
        </span>
      )}
      <Heading className="mb-1 font-display text-[19px] tracking-normal">{title}</Heading>
      {description && <p className="subtitle max-w-xs">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
