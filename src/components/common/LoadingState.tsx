import { Skeleton } from '@/components/ui/skeleton'
import { cn } from '@/lib/utils'

type LoadingStateProps = {
  /** Announced to screen readers. */
  label?: string
  /** Number of skeleton lines. */
  lines?: number
  className?: string
}

export function LoadingState({ label = 'Loading…', lines = 3, className }: LoadingStateProps) {
  return (
    <div role="status" className={cn('grid gap-3', className)}>
      <span className="sr-only">{label}</span>
      {Array.from({ length: lines }, (_, i) => (
        <Skeleton key={i} className={cn('h-4', i === lines - 1 ? 'w-2/3' : 'w-full')} />
      ))}
    </div>
  )
}
