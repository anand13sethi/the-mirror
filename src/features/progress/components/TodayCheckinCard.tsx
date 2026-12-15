import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { DailyCheckinForm, type DailyCheckin } from '@/features/checkins'
import { formatDay, measure, NOT_LOGGED } from '../summary'
import { ValueRow } from './ValueRow'

type TodayCheckinCardProps = {
  /** Today's IST day, `YYYY-MM-DD`. */
  day: string
  /** Today's saved check-in, if there is one. */
  saved: DailyCheckin | undefined
  prefillWorkout: boolean
}

/** Opens the daily form, or shows what was saved today. The database enforces the one save. */
export function TodayCheckinCard({ day, saved, prefillWorkout }: TodayCheckinCardProps) {
  const [open, setOpen] = useState(false)
  return (
    <Card>
      <CardHeader>
        <div className="grid gap-0.5">
          <CardTitle>Today&apos;s check-in</CardTitle>
          <p className="subtitle">{formatDay(day)}</p>
        </div>
      </CardHeader>

      {saved ? (
        <div className="grid gap-3">
          <p className="text-[14px] font-semibold">Already saved for today.</p>
          <dl className="grid gap-2">
            <ValueRow label="Sleep last night" value={measure(saved.sleepHours, 'hours')} />
            <ValueRow label="Workout" value={workoutLabel(saved.workout)} />
            <ValueRow label="Steps" value={measure(saved.stepsK, 'thousand')} />
          </dl>
          <p className="subtitle">Saved check-ins cannot be edited.</p>
        </div>
      ) : open ? (
        <DailyCheckinForm
          day={day}
          prefillWorkout={prefillWorkout}
          onCancel={() => setOpen(false)}
        />
      ) : (
        <div className="grid gap-3">
          <p className="subtitle">
            Sleep, workout and steps for today. You can save it once for today.
          </p>
          <div>
            <Button onClick={() => setOpen(true)}>Start check-in</Button>
          </div>
        </div>
      )}
    </Card>
  )
}

function workoutLabel(workout: boolean | null): string {
  if (workout === null) return NOT_LOGGED
  return workout ? 'Yes' : 'No'
}
