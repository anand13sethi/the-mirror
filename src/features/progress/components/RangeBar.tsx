import { cn } from '@/lib/utils'
import { RANGES, rangeInfo, type RangeKey } from '../ranges'

/**
 * The time range of the charts: 1M, 3M, 6M, 1Y or All. It stays under the top bar as the page
 * scrolls, so a different range is one tap away from any chart. The choice is kept on this device.
 */
export function RangeBar({
  value,
  onChange,
}: {
  value: RangeKey
  onChange: (next: RangeKey) => void
}) {
  return (
    <div className="sticky top-(--topbar-height) z-(--z-topbar) -mx-1 bg-background/90 px-1 py-2 backdrop-blur-md">
      <div
        role="group"
        aria-label="Time range for the charts"
        className="grid max-w-md grid-cols-5 gap-1 rounded-pill bg-soft p-1"
      >
        {RANGES.map((range) => (
          <button
            key={range.key}
            type="button"
            aria-pressed={value === range.key}
            aria-label={range.words.replace(/^the /, '')}
            onClick={() => onChange(range.key)}
            className={cn(
              'min-h-11 rounded-pill px-2 text-[14px] font-medium transition-colors',
              value === range.key
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {range.label}
          </button>
        ))}
      </div>
      <p role="status" className="sr-only">
        {`Showing ${rangeInfo(value).words}.`}
      </p>
    </div>
  )
}
