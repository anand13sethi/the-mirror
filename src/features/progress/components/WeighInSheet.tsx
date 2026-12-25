import { Check, Lock } from 'lucide-react'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import {
  baselineOf,
  BodyCheckinForm,
  istDay,
  istWeekStart,
  useBodyCheckins,
  weeklyOf,
} from '@/features/checkins'
import { toAppError } from '@/lib/errors'
import { useBaselineSkipped } from '../baseline-entry'
import { formatShortDay, measure } from '../summary'

function Values({ label, value }: { label: string; value: string }) {
  return (
    <div className="grid gap-0.5">
      <dt className="text-[13px] text-muted-foreground">{label}</dt>
      <dd className="m-0 font-display text-[20px] tracking-[-0.02em]">{value}</dd>
    </div>
  )
}

function Body({ onDone }: { onDone: () => void }) {
  const body = useBodyCheckins(true)
  const [skipped, setSkipped] = useBaselineSkipped()
  const weekStart = istWeekStart(istDay())

  if (body.isError) {
    return (
      <ErrorState
        as="h3"
        title="Weigh-in"
        message={toAppError(body.error).message}
        onRetry={() => void body.refetch()}
      />
    )
  }
  if (!body.data) return <LoadingState label="Loading your metrics…" />

  const baseline = baselineOf(body.data)
  const thisWeek = weeklyOf(body.data, weekStart)

  if (thisWeek) {
    return (
      <div className="grid gap-5">
        <p className="flex items-center gap-2 text-[15px] font-medium">
          <Check className="size-4 text-success" aria-hidden="true" />
          Saved for this week
        </p>
        <dl className="grid gap-3 rounded-lg bg-soft p-4 sm:grid-cols-3">
          <Values label="Weight" value={measure(thisWeek.weightKg, 'kg')} />
          <Values label="Waist" value={measure(thisWeek.waistCm, 'cm')} />
          <Values label="Body fat" value={measure(thisWeek.bodyFatPct, '%')} />
        </dl>
        <p className="subtitle">The next one opens on Monday.</p>
        <div>
          <Button variant="secondary" onClick={onDone}>
            Done
          </Button>
        </div>
      </div>
    )
  }

  if (!baseline && !skipped) {
    return (
      <div className="grid gap-5">
        <div className="grid gap-1">
          <h3 className="mb-0 text-[19px]">Your starting point</h3>
          <p className="subtitle">
            Once, so later weeks have something to compare with. Every field is optional.
          </p>
        </div>
        <BodyCheckinForm isJoin />
        <div className="border-t border-border pt-4">
          <Button variant="ghost" onClick={() => setSkipped(true)}>
            Skip the starting point
          </Button>
          <p className="subtitle mt-1 text-[13px]">
            We will not ask again on this device. You can add it later from here.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="grid gap-5">
      <p className="subtitle">Week of {formatShortDay(weekStart)}. Takes a minute.</p>
      <BodyCheckinForm isJoin={false} onSaved={onDone} />
      {!baseline && (
        <div className="border-t border-border pt-4">
          <Button variant="ghost" onClick={() => setSkipped(false)}>
            Add your starting point first
          </Button>
        </div>
      )}
    </div>
  )
}

/**
 * The weekly weigh-in as a sheet: weight, waist and body fat, private to the person. It is the one
 * form behind both the Home reminder and the Progress screen, so nobody is sent to another page to
 * enter three numbers. A first visit offers the one-off starting point, which can be skipped, and
 * the skip is remembered on this device.
 */
export function WeighInSheet({
  open,
  onOpenChange,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
}) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        title="Weekly weigh-in"
        description="Weight, waist and body fat. A blank stays “Not logged”."
      >
        <div className="grid gap-5">
          <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
            <Lock className="size-3.5 shrink-0" aria-hidden="true" />
            Only you can see these. They never appear in the circle or any ranking.
          </p>
          {open && <Body onDone={() => onOpenChange(false)} />}
        </div>
      </SheetContent>
    </Sheet>
  )
}
