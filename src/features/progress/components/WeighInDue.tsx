import { Scale } from 'lucide-react'
import { lazy, Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { istDay, istWeekStart, useBodyCheckins, weeklyOf } from '@/features/checkins'
import { cn } from '@/lib/utils'

// The sheet and its form are fetched the first time the button is pressed, not with Home.
const WeighInSheet = lazy(() =>
  import('./WeighInSheet').then((module) => ({ default: module.WeighInSheet })),
)

/**
 * A quiet line on Home when this week's weigh-in is still open, with a button that opens the
 * weigh-in sheet right there. It shows nothing for anyone who is not a member, while anything is
 * loading, if the read fails, and once this week's values are saved. The numbers are never shown
 * here: it only asks.
 */
export function WeighInDue({ className }: { className?: string }) {
  const { isConfigured, user } = useAuth()
  const access = useAccess()
  const enabled = isConfigured && user !== null && access.data?.isMember === true
  const body = useBodyCheckins(enabled)
  const [open, setOpen] = useState(false)
  const [everOpened, setEverOpened] = useState(false)

  if (!enabled || !body.data) return null
  const due = weeklyOf(body.data, istWeekStart(istDay())) === undefined

  return (
    <>
      {due && (
        <section
          aria-labelledby="weigh-in-due-heading"
          className={cn(
            'flex flex-wrap items-center justify-between gap-x-4 gap-y-3 surface-soft px-5 py-4',
            className,
          )}
        >
          <div className="flex min-w-0 items-start gap-3">
            <span
              aria-hidden="true"
              className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-surface text-accent-foreground"
            >
              <Scale className="size-4" />
            </span>
            <div className="grid gap-0.5">
              <p id="weigh-in-due-heading" className="font-display text-[16px]/tight font-medium">
                This week’s weigh-in is open
              </p>
              <p className="subtitle text-[13px]">Weight, waist and body fat. Only you see it.</p>
            </div>
          </div>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              setEverOpened(true)
              setOpen(true)
            }}
          >
            Add this week’s values
          </Button>
        </section>
      )}
      {everOpened && (
        <Suspense fallback={null}>
          <WeighInSheet open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  )
}
