import { Check, Lock } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { BodyCheckin } from '@/features/checkins'
import type { BaselineEntry } from '../baseline-entry'
import {
  formatShortDay,
  joinBaseline,
  latestWeekly,
  measure,
  NOT_LOGGED,
  weeklyFor,
} from '../summary'
import { BaselinePrompt } from './BaselinePrompt'

type Props = {
  rows: BodyCheckin[]
  /** The Monday of the current IST week. */
  weekStart: string
  baselineEntry: BaselineEntry
  /** Opens the weigh-in sheet. The form is not on this page; it is the same sheet as on Home. */
  onOpenWeighIn: () => void
}

/** Which weekly entry the panel shows, and how it is labelled. */
function shown(rows: BodyCheckin[], weekStart: string) {
  const thisWeek = weeklyFor(rows, weekStart)
  if (thisWeek) return { row: thisWeek, label: 'This week', saved: true }
  const latest = latestWeekly(rows)
  if (latest) {
    return {
      row: latest,
      label: `Latest, week of ${formatShortDay(latest.weekStart)}`,
      saved: false,
    }
  }
  return { row: undefined, label: 'No weekly entry yet', saved: false }
}

/** The baseline's three values as label and text. */
function started(row: BodyCheckin): [string, string][] {
  return [
    ['Weight', measure(row.weightKg, 'kg')],
    ['Waist', measure(row.waistCm, 'cm')],
    ['Body fat', measure(row.bodyFatPct, '%')],
  ]
}

function Value({ value }: { value: string }) {
  return value === NOT_LOGGED ? (
    <span className="text-[14px] text-muted-foreground">{value}</span>
  ) : (
    <span className="font-display text-[22px]/none font-medium tracking-[-0.01em] tabular-nums">
      {value}
    </span>
  )
}

/**
 * "Body check-in": the person's own latest weekly values, clearly private. A blank reads "Not
 * logged" (never zero, never a miss). The action to add this week's values is a link to the
 * Update page's Metrics mode; the form is not here.
 */
export function BodyCheckinPanel({ rows, weekStart, baselineEntry, onOpenWeighIn }: Props) {
  const { row, label, saved } = shown(rows, weekStart)
  const baseline = joinBaseline(rows)
  const current: [string, string][] = [
    ['Weight', measure(row?.weightKg ?? null, 'kg')],
    ['Waist', measure(row?.waistCm ?? null, 'cm')],
    ['Body fat', measure(row?.bodyFatPct ?? null, '%')],
  ]

  return (
    <section
      aria-labelledby="progress-body-heading"
      className="grid content-start gap-5 surface-soft p-5 sm:p-6"
    >
      <div className="grid gap-2">
        <div className="flex items-center justify-between gap-3">
          <h2 id="progress-body-heading" className="mb-0">
            Body check-in
          </h2>
          <Badge variant="neutral" className="gap-1.5 bg-surface">
            <Lock className="size-3" aria-hidden="true" />
            Private
          </Badge>
        </div>
        <p className="subtitle">Only you can see this. It is never in the leaderboard.</p>
      </div>

      <div>
        <p className="mb-1 eyebrow">{label}</p>
        <dl className="grid divide-y divide-border/70">
          {current.map(([name, value]) => (
            <div key={name} className="flex min-h-12 items-center justify-between gap-3 py-2">
              <dt className="text-[14px] text-muted-foreground">{name}</dt>
              <dd>
                <Value value={value} />
              </dd>
            </div>
          ))}
        </dl>
      </div>

      {saved ? (
        <p className="flex items-center gap-2 text-[14px] font-medium text-accent-foreground">
          <Check className="size-4" aria-hidden="true" />
          Saved for this week
        </p>
      ) : (
        <div>
          <Button onClick={onOpenWeighIn}>Add this week’s values</Button>
        </div>
      )}

      {baseline ? (
        <div className="grid gap-2 border-t border-border/70 pt-5">
          <p className="eyebrow">Where you started</p>
          <dl className="grid grid-cols-3 gap-2">
            {started(baseline).map(([name, value]) => (
              <div key={name} className="min-w-0">
                <dt className="text-[12px] text-muted-foreground">{name}</dt>
                <dd className="text-[14px] font-medium">{value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : baselineEntry.promptShown ? (
        <BaselinePrompt entry={baselineEntry} onOpenWeighIn={onOpenWeighIn} />
      ) : (
        <p className="border-t border-border/70 pt-4 text-[13px] text-muted-foreground">
          No starting point yet.{' '}
          <button
            type="button"
            onClick={onOpenWeighIn}
            className="min-h-11 font-medium text-foreground underline underline-offset-4"
          >
            Add a starting point
          </button>
        </p>
      )}
    </section>
  )
}
