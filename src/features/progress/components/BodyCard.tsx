import { useState } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { BodyCheckinForm, type BodyCheckin } from '@/features/checkins'
import type { BaselineEntry } from '../baseline-entry'
import { formatShortDay, joinBaseline, latestWeekly, measure, weeklyFor } from '../summary'
import { ValueRow } from './ValueRow'

type BodyCardProps = {
  rows: BodyCheckin[]
  /** The Monday of the current IST week. */
  weekStart: string
  /** The shared baseline entry; the prompt above holds the one "Add baseline" while it shows. */
  baselineEntry: BaselineEntry
}

/**
 * The latest weekly body check-in, the baseline, and this week's entry. Body metrics are shown as
 * they are and never scored against a target; a blank shows "not logged" and is not a miss.
 */
export function BodyCard({ rows, weekStart, baselineEntry }: BodyCardProps) {
  const [open, setOpen] = useState(false)
  const latest = latestWeekly(rows)
  const baseline = joinBaseline(rows)
  const thisWeek = weeklyFor(rows, weekStart)

  return (
    <Card>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Body</CardTitle>
          <p className="subtitle">Weekly check-in. Body metrics are not scored against a target.</p>
        </div>
      </CardHeader>

      <div className="grid divide-y divide-border">
        <section
          className="grid gap-2 py-3 first:pt-0 last:pb-0"
          aria-label="Latest weekly check-in"
        >
          <h3 className="text-[13px]">
            {latest
              ? `Latest weekly, week of ${formatShortDay(latest.weekStart)}`
              : 'Latest weekly'}
          </h3>
          {latest ? <Measures row={latest} /> : <p className="subtitle">No weekly check-in yet.</p>}
        </section>

        <section className="grid gap-2 py-3 first:pt-0 last:pb-0" aria-label="Baseline">
          <h3 className="text-[13px]">Baseline</h3>
          {baseline ? (
            <Measures row={baseline} />
          ) : (
            <>
              <p className="subtitle">No baseline yet.</p>
              {/* While the prompt shows, it is the one entry point and holds the form. */}
              {!baselineEntry.promptShown &&
                (baselineEntry.formOpen ? (
                  <BodyCheckinForm isJoin onCancel={baselineEntry.closeForm} />
                ) : (
                  <div>
                    <Button variant="secondary" onClick={baselineEntry.openForm}>
                      Add baseline
                    </Button>
                  </div>
                ))}
            </>
          )}
        </section>

        <section className="grid gap-3 py-3 first:pt-0 last:pb-0" aria-label="This week">
          <h3 className="text-[13px]">This week</h3>
          {thisWeek ? (
            <div>
              <Badge variant="success">Saved for this week</Badge>
            </div>
          ) : open ? (
            <BodyCheckinForm isJoin={false} onCancel={() => setOpen(false)} />
          ) : (
            <div>
              <Button variant="secondary" onClick={() => setOpen(true)}>
                Log this week
              </Button>
            </div>
          )}
        </section>
      </div>
    </Card>
  )
}

function Measures({ row }: { row: BodyCheckin }) {
  return (
    <dl className="grid gap-2">
      <ValueRow label="Weight" value={measure(row.weightKg, 'kg')} />
      <ValueRow label="Waist" value={measure(row.waistCm, 'cm')} />
      <ValueRow label="Body fat" value={measure(row.bodyFatPct, '%')} />
    </dl>
  )
}
