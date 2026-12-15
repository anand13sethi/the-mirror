import { Lock } from 'lucide-react'
import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import type { BodyCheckin } from '@/features/checkins'
import { cn } from '@/lib/utils'
import { NOT_LOGGED } from '../summary'
import {
  bodyTrend,
  describeChange,
  formatValue,
  TREND_METRICS,
  trendEmptyText,
  type Change,
  type Trend,
  type TrendMetric,
} from '../trends'
import { TrendChart } from './TrendChart'

/** One change in words. A change that cannot be worked out yet says so, calmly. */
function ChangeLine({
  label,
  change,
  trend,
}: {
  label: string
  change: Change | null
  trend: Trend
}) {
  let text = describeChange(change, trend.metric)
  if (change === null && trend.logged > 0) text = 'Log one more week to see this'
  return (
    <div className="grid gap-1">
      <dt className="text-[12px] text-muted-foreground">{label}</dt>
      <dd
        className={cn(
          change === null
            ? 'text-[14px] text-muted-foreground'
            : 'font-display text-[20px]/[1.2] font-medium',
        )}
      >
        {text}
      </dd>
    </div>
  )
}

/**
 * "Body trends": a calm, private trend of one measure at a time. The words say lower or higher,
 * never better or worse, and the chart has no colour judgement. Missing weeks are gaps.
 */
export function BodyTrends({ rows }: { rows: BodyCheckin[] }) {
  const [metric, setMetric] = useState<TrendMetric>('weight')
  const trend = bodyTrend(rows, metric)
  const empty = trendEmptyText(trend)

  return (
    <section aria-labelledby="progress-trends-heading" className="grid gap-5 surface p-5 sm:p-6">
      <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
        <h2 id="progress-trends-heading" className="mb-0">
          Body trends
        </h2>
        <Badge variant="neutral" className="gap-1.5">
          <Lock className="size-3" aria-hidden="true" />
          Private
        </Badge>
      </div>

      <div
        role="group"
        aria-label="Measure"
        className="grid grid-cols-3 gap-1 rounded-pill bg-soft p-1 sm:max-w-sm"
      >
        {TREND_METRICS.map((item) => (
          <button
            key={item.key}
            type="button"
            aria-pressed={metric === item.key}
            onClick={() => setMetric(item.key)}
            className={cn(
              'min-h-11 rounded-pill px-2 text-[14px] font-medium transition-colors',
              metric === item.key
                ? 'bg-card text-foreground shadow-sm'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="grid gap-6 md:grid-cols-[minmax(0,1fr)_280px] md:gap-8">
        <div className="min-w-0">
          {empty === '' ? (
            <TrendChart trend={trend} />
          ) : (
            <div className="grid min-h-40 content-center gap-1 rounded-2xl bg-soft/60 p-5">
              <p className="font-display text-[22px]/tight font-medium">
                {trend.logged === 0
                  ? NOT_LOGGED
                  : formatValue(trend.latest?.value ?? null, trend.metric)}
              </p>
              <p className="subtitle">
                {empty === NOT_LOGGED ? 'Log two weeks to see a trend' : empty}
              </p>
            </div>
          )}
        </div>

        <div className="grid content-start gap-4 rounded-2xl bg-soft p-5">
          <h3 className="mb-0">Latest changes</h3>
          <dl className="grid gap-4">
            <ChangeLine label="Weekly change" change={trend.weekly} trend={trend} />
            <ChangeLine label="Overall change" change={trend.overall} trend={trend} />
          </dl>
          <p className="subtitle text-[13px]">
            Only you can see this. Change is measured from your starting point, and a missing week
            is a gap, not a zero.
          </p>
        </div>
      </div>
    </section>
  )
}
