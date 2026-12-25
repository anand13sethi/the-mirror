import { Check, Lock } from 'lucide-react'
import { useState } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import {
  baselineOf,
  BodyCheckinForm,
  istDay,
  istWeekStart,
  useBodyCheckins,
  weeklyOf,
  type BodyCheckin,
} from '@/features/checkins'
import { useBaselineSkipped } from '@/features/progress'
import { toAppError } from '@/lib/errors'

/** "14 Dec" for a `YYYY-MM-DD` day, formatted in UTC so the day never shifts with the time zone. */
function shortDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    day: 'numeric',
    month: 'short',
    timeZone: 'UTC',
  })
}

function measure(value: number | null, unit: string): string {
  return value === null ? 'Not logged' : `${value} ${unit}`
}

/**
 * The weekly body values: weight, waist and body fat. A first visit offers the one-off baseline
 * (which can be put off); after that, one check-in per IST week, then a calm "saved" state. Body
 * values are private to the person, and this mode says so first.
 */
export function MetricsMode() {
  const body = useBodyCheckins(true)
  // Remembered on this device, per person, so a skipped starting point is not asked for again.
  const [skippedBaseline, setSkippedBaseline] = useBaselineSkipped()
  const [announcement, setAnnouncement] = useState('')
  const weekStart = istWeekStart(istDay())

  return (
    <div className="grid items-start gap-6 md:grid-cols-[minmax(0,1fr)_minmax(0,22.5rem)] md:gap-10">
      <Card variant="soft" className="md:sticky md:top-6 md:order-2 md:col-start-2 md:row-start-1">
        <div className="flex items-start gap-4">
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-full bg-surface text-accent-foreground"
          >
            <Lock className="size-4" />
          </span>
          <div className="grid gap-1">
            <h2 className="mb-0 text-[19px]">Just for you</h2>
            <p className="text-[15px]/[1.5] text-foreground">
              Only you can see these. They never appear in the circle or any ranking.
            </p>
            <p className="subtitle text-[13px]">
              Leave a field blank and it simply stays “Not logged”.
            </p>
          </div>
        </div>
      </Card>

      <div className="md:col-start-1 md:row-start-1">
        <Content
          state={{
            isPending: body.isPending,
            error: body.isError ? toAppError(body.error).message : null,
            rows: body.data ?? [],
          }}
          weekStart={weekStart}
          skippedBaseline={skippedBaseline}
          onSkipBaseline={setSkippedBaseline}
          onSaved={setAnnouncement}
          onRetry={() => void body.refetch()}
        />
        <p role="status" className="sr-only">
          {announcement}
        </p>
      </div>
    </div>
  )
}

type ContentProps = {
  state: { isPending: boolean; error: string | null; rows: BodyCheckin[] }
  weekStart: string
  skippedBaseline: boolean
  onSkipBaseline: (skipped: boolean) => void
  onSaved: (message: string) => void
  onRetry: () => void
}

function Content({
  state,
  weekStart,
  skippedBaseline,
  onSkipBaseline,
  onSaved,
  onRetry,
}: ContentProps) {
  if (state.error !== null) {
    return (
      <Card>
        <ErrorState as="h2" title="Metrics" message={state.error} onRetry={onRetry} />
      </Card>
    )
  }
  if (state.isPending) {
    return (
      <Card>
        <LoadingState label="Loading your metrics…" />
      </Card>
    )
  }

  const baseline = baselineOf(state.rows)
  const thisWeek = weeklyOf(state.rows, weekStart)

  if (!baseline && !skippedBaseline) {
    return (
      <Card className="grid gap-6">
        <div className="grid gap-1">
          <h2 className="mb-0 text-[22px]">Your starting point</h2>
          <p className="subtitle text-[15px]">A starting point. Every field is optional.</p>
        </div>
        <BodyCheckinForm isJoin onSaved={() => onSaved('Baseline saved.')} />
        <div className="border-t border-border pt-4">
          <Button variant="ghost" onClick={() => onSkipBaseline(true)}>
            Continue to this week’s values
          </Button>
        </div>
      </Card>
    )
  }

  if (thisWeek) {
    return (
      <Card className="grid gap-5">
        <div className="flex items-start gap-3">
          <span
            aria-hidden="true"
            className="mt-1 grid size-8 shrink-0 place-items-center rounded-full bg-success-soft text-success"
          >
            <Check className="size-4" />
          </span>
          <div className="grid gap-1">
            <h2 className="mb-0 text-[22px]">Saved for this week</h2>
            <p className="subtitle text-[15px]">
              Week of {shortDay(weekStart)}. The next one opens on Monday.
            </p>
          </div>
        </div>
        <dl className="grid gap-3 rounded-lg bg-soft p-4 sm:grid-cols-3">
          <SavedValue label="Weight" value={measure(thisWeek.weightKg, 'kg')} />
          <SavedValue label="Waist" value={measure(thisWeek.waistCm, 'cm')} />
          <SavedValue label="Body fat" value={measure(thisWeek.bodyFatPct, '%')} />
        </dl>
      </Card>
    )
  }

  return (
    <Card className="grid gap-6">
      <div className="grid gap-1">
        <h2 className="mb-0 text-[22px]">This week’s values</h2>
        <p className="subtitle text-[15px]">Week of {shortDay(weekStart)}. Takes a minute.</p>
      </div>
      <BodyCheckinForm isJoin={false} onSaved={() => onSaved('Saved for this week.')} />
      {!baseline && (
        <div className="border-t border-border pt-4">
          <Button variant="ghost" onClick={() => onSkipBaseline(false)}>
            Add your starting point first
          </Button>
        </div>
      )}
    </Card>
  )
}

function SavedValue({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="m-0 font-display text-[20px] tracking-[-0.02em]">{value}</dd>
    </div>
  )
}
