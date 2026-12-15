import { cn } from '@/lib/utils'
import { rowStatus, weekRows } from '../week-rows'
import type { WeekCounts } from '../summary'

/** A row of small dots, filled up to `filled`. Decorative: the numbers carry the meaning. */
export function Dots({
  filled,
  total,
  className,
}: {
  filled: number
  total: number
  className?: string
}) {
  return (
    <span aria-hidden="true" className={cn('flex items-center gap-1.5', className)}>
      {Array.from({ length: total }, (_, index) => (
        <span
          key={index}
          className={cn('size-2 rounded-full', index < filled ? 'bg-moss' : 'bg-muted-soft/35')}
        />
      ))}
    </span>
  )
}

/**
 * The week's three targets as plain rows (no boxes): the label, the count over the target in the
 * serif face, dots, and the unit with the status in words. Each row is also one sentence for
 * screen readers. Used on Home; Progress shows the same rows with more detail.
 */
export function WeekProgressRows({
  counts,
  className,
}: {
  counts: WeekCounts
  className?: string
}) {
  return (
    <ul className={cn('grid gap-5', className)}>
      {weekRows(counts).map((row) => (
        <li key={row.key} className="grid gap-2">
          <span className="sr-only">
            {`${row.label}: ${Math.min(row.count, row.target)} of ${row.target} ${row.sentence}. ${rowStatus(row)}.`}
          </span>
          <div aria-hidden="true" className="flex items-baseline justify-between gap-3">
            <span className="text-[14px] font-medium">{row.label}</span>
            <span className="font-display text-[28px]/none font-medium tracking-[-0.02em] tabular-nums">
              {Math.min(row.count, row.target)}
              <span className="text-[17px] text-muted-foreground">/{row.target}</span>
            </span>
          </div>
          <div aria-hidden="true" className="flex items-center justify-between gap-3">
            <Dots filled={Math.min(row.count, row.target)} total={row.target} />
            <span className="text-[13px] text-muted-foreground">
              {row.caption} · {rowStatus(row).toLowerCase()}
            </span>
          </div>
        </li>
      ))}
    </ul>
  )
}
