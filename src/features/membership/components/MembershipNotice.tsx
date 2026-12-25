import { lazy, Suspense, useState } from 'react'
import { Button } from '@/components/ui/button'
import { useHomeCounts } from '@/features/home'
import { useMembershipGate } from '../hooks/use-membership-gate'

// The circle sheet is fetched the first time it is opened, not with Home.
const MembershipSheet = lazy(() =>
  import('./MembershipSheet').then((module) => ({ default: module.MembershipSheet })),
)

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

/**
 * A gentle line on Home, only when something needs the viewer: people waiting at the door, or open
 * votes the viewer has not cast. Nothing at all otherwise (and nothing is read for anyone outside
 * the group). The two numbers come from the one count Home asks for; the lists are read only when
 * "Review" opens the circle sheet. The admin does not vote, so sees waiting people only.
 */
export function MembershipNotice() {
  const [open, setOpen] = useState(false)
  const [wanted, setWanted] = useState(false)
  const { allowed } = useMembershipGate()
  const counts = useHomeCounts()

  const people = counts.data?.waiting ?? 0
  const votes = counts.data?.openVotes ?? 0

  const parts = [
    people > 0 ? `${people} ${plural(people, 'person', 'people')} at the door.` : null,
    votes > 0 ? `${votes} ${plural(votes, 'vote', 'votes')} open.` : null,
  ].filter(Boolean)

  return (
    <>
      {allowed && parts.length > 0 && (
        <div className="flex items-center justify-between gap-3">
          <p className="flex min-w-0 items-center gap-2.5 text-[15px]">
            <span aria-hidden="true" className="size-2 shrink-0 rounded-full bg-brass" />
            <span>{parts.join(' ')}</span>
          </p>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setWanted(true)
              setOpen(true)
            }}
          >
            Review
          </Button>
        </div>
      )}
      {/* Mounted once wanted, even when the line goes away, so a vote that clears it does not yank the sheet. */}
      {wanted && (
        <Suspense fallback={null}>
          <MembershipSheet open={open} onOpenChange={setOpen} />
        </Suspense>
      )}
    </>
  )
}
