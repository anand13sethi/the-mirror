import { Check, Moon } from 'lucide-react'
import { lazy, Suspense, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { Skeleton } from '@/components/ui/skeleton'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { offerPushPrompt } from '@/features/notifications'
import { addDays, istWeekStart } from '../ist'
import { savedSummary, weekdayName } from '../card-text'
import { useDailyCheckins, useWorkoutPostDays } from '../hooks/use-checkins'
import { useCheckinOpen, useIstToday } from '../hooks/use-ist-today'

// The form (and the form libraries behind it) is fetched when the sheet is first opened, not with Home.
const DailyCheckinForm = lazy(() =>
  import('./DailyCheckinForm').then((module) => ({ default: module.DailyCheckinForm })),
)

/** "Tuesday, 15 December" for the sheet description. */
function longDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString('en-GB', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    timeZone: 'UTC',
  })
}

type CheckinCardProps = {
  /** A link asked for the sheet (`/home?checkin=1`). It opens only when there is something to save. */
  openRequested?: boolean
  /** Called once the request has been looked at, whether or not the sheet opened. */
  onOpenHandled?: () => void
  /** Called after a check-in is saved, for whatever on the page counts it (the live standings). */
  onSaved?: () => void
}

/**
 * Today's check-in on Home: a dark, soft surface with one button. Tapping it opens the real daily
 * form in a sheet; once saved the card says so, calmly (no confetti, no streak flourish). Members
 * only: for anyone else it renders nothing. The database accepts one check-in, for today only and
 * until 23:55 IST, so a missed yesterday cannot be filled in and, from 23:55, the card says that
 * today has closed and offers nothing.
 */
export function CheckinCard({ openRequested = false, onOpenHandled, onSaved }: CheckinCardProps) {
  const { isConfigured, user } = useAuth()
  const access = useAccess()
  const enabled = isConfigured && user !== null && access.data?.isMember === true
  const today = useIstToday()
  const windowOpen = useCheckinOpen()
  const weekStart = istWeekStart(today)
  const daily = useDailyCheckins(enabled, weekStart)
  const workoutPosts = useWorkoutPostDays(enabled, weekStart)
  const [open, setOpen] = useState(false)

  const saved = daily.data?.find((row) => row.day === today)
  // A deep link is acted on once what it needs is known, or known to be out of reach, and then
  // reported as handled so the caller can drop it from the address. State is adjusted while
  // rendering, which React allows for a component's own state when guarded like this.
  const settled = !access.isPending && (!enabled || !(daily.isPending || workoutPosts.isPending))
  const [consumed, setConsumed] = useState(false)
  if (openRequested && settled && !consumed) {
    setConsumed(true)
    const canOpen = enabled && daily.data !== undefined && workoutPosts.data !== undefined
    if (canOpen && saved === undefined && windowOpen) setOpen(true)
  } else if (!openRequested && consumed) {
    setConsumed(false)
  }
  useEffect(() => {
    if (consumed) onOpenHandled?.()
  }, [consumed, onOpenHandled])

  if (!enabled) return null

  if (!daily.data || !workoutPosts.data) {
    return (
      <section aria-label="Today's check-in" className="rounded-card bg-ink p-5 shadow-card sm:p-6">
        <Skeleton className="h-4 w-1/3 bg-sidebar-accent" />
        <Skeleton className="mt-4 h-8 w-2/3 bg-sidebar-accent" />
        <Skeleton className="mt-8 h-11 w-28 rounded-pill bg-sidebar-accent" />
      </section>
    )
  }

  const yesterday = addDays(today, -1)
  // Only judged inside this week's rows: on a Monday yesterday belongs to last week's query.
  const yesterdayMissed = yesterday >= weekStart && !daily.data.some((row) => row.day === yesterday)
  const closed = !saved && !windowOpen

  return (
    <section
      aria-labelledby="checkin-heading"
      className={`flex min-h-[188px] flex-col justify-between rounded-card p-5 text-primary-foreground shadow-card transition-colors sm:p-6 ${
        saved ? 'bg-checkin-done' : 'bg-ink'
      }`}
    >
      <div>
        <p
          className={`flex items-center gap-2 text-[12px] font-medium tracking-[0.04em] ${
            saved ? 'text-primary-foreground/85' : 'text-brass'
          }`}
        >
          {saved ? (
            <Check aria-hidden="true" className="size-3.5" strokeWidth={2.5} />
          ) : (
            <Moon aria-hidden="true" className="size-3.5" strokeWidth={2} />
          )}
          {saved
            ? 'Logged for today'
            : closed
              ? 'Closed · 11:55 PM IST'
              : 'Due by 11:55 PM IST · reminder at 11 PM'}
        </p>
        <h2
          id="checkin-heading"
          className="mt-2 mb-0 font-display text-[32px]/[1.04] font-medium tracking-[-0.025em] text-primary-foreground"
        >
          {saved
            ? `Logged for ${weekdayName(today)}.`
            : closed
              ? 'Closed for today.'
              : 'Close the loop.'}
        </h2>
        <p className="mt-2 text-[13px]/[1.45] text-sidebar-foreground">
          {saved
            ? savedSummary(saved).join(' · ')
            : closed
              ? "Today's check-in closed at 11:55 PM. Tomorrow starts clean."
              : yesterdayMissed
                ? 'Yesterday was not logged. Today still counts.'
                : 'Sleep, workout and steps. One save a day.'}
        </p>
      </div>
      {!saved && !closed && (
        <div className="mt-5">
          <Button variant="inverse" onClick={() => setOpen(true)}>
            Check in
          </Button>
        </div>
      )}

      {!closed && (
        <Sheet open={open} onOpenChange={setOpen}>
          <SheetContent
            title="Check in"
            description={`${longDay(today)}. One save for today, no edits after.`}
          >
            <Suspense fallback={<Skeleton className="h-64 w-full" />}>
              <DailyCheckinForm
                prefillWorkout={workoutPosts.data.includes(today)}
                onCancel={() => setOpen(false)}
                onSaved={() => {
                  setOpen(false)
                  toast(`Logged for ${weekdayName(today)}.`)
                  offerPushPrompt()
                  onSaved?.()
                }}
              />
            </Suspense>
          </SheetContent>
        </Sheet>
      )}
    </section>
  )
}
