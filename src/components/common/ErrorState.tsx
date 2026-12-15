import { TriangleAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

type ErrorStateProps = {
  title?: string
  /** Heading element for the title; pick the level that fits the page outline. */
  as?: 'h1' | 'h2' | 'h3'
  message?: string
  /** When provided, a retry button is shown. */
  onRetry?: () => void
  retryLabel?: string
  className?: string
}

export function ErrorState({
  title = 'Something went wrong',
  as: Heading = 'h3',
  message,
  onRetry,
  retryLabel = 'Try again',
  className,
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn('flex flex-col items-center px-4 py-10 text-center', className)}
    >
      <span
        aria-hidden="true"
        className="mb-3 grid size-12 place-items-center rounded-full bg-destructive-soft text-destructive"
      >
        <TriangleAlert className="size-5" />
      </span>
      <Heading className="mb-1 font-display text-[19px] tracking-normal">{title}</Heading>
      {message && <p className="subtitle max-w-xs">{message}</p>}
      {onRetry && (
        <Button variant="secondary" size="sm" className="mt-4" onClick={onRetry}>
          {retryLabel}
        </Button>
      )}
    </div>
  )
}
