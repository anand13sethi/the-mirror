import type { LucideIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '@/lib/utils'

type EmptyStateProps = {
  title: string
  description?: string
  icon?: LucideIcon
  /** Optional call to action, e.g. a <Button>. */
  action?: ReactNode
  className?: string
}

export function EmptyState({ title, description, icon: Icon, action, className }: EmptyStateProps) {
  return (
    <div className={cn('flex flex-col items-center px-4 py-10 text-center', className)}>
      {Icon && (
        <span
          aria-hidden="true"
          className="mb-3 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
        >
          <Icon className="size-5" />
        </span>
      )}
      <h3 className="mb-1">{title}</h3>
      {description && <p className="subtitle max-w-xs">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  )
}
