import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { useProposals, useWaitingAccounts } from '../hooks/use-membership'
import { useMembershipGate } from '../hooks/use-membership-gate'
import { MembershipSheet } from './MembershipSheet'

const plural = (count: number, one: string, many: string) => (count === 1 ? one : many)

/**
 * A gentle line on Home, only when something needs the viewer: people waiting at the door, or open
 * votes the viewer has not cast. Nothing at all otherwise (and nothing is read for anyone outside
 * the group). "Review" opens the circle sheet. The admin does not vote, so sees waiting people only.
 */
export function MembershipNotice() {
  const [open, setOpen] = useState(false)
  const { allowed, isMember } = useMembershipGate()
  const waiting = useWaitingAccounts(allowed)
  const proposals = useProposals(allowed && isMember)

  const people = waiting.data?.length ?? 0
  const votes = isMember
    ? (proposals.data ?? []).filter((p) => p.status === 'pending' && p.myVote === null).length
    : 0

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
          <Button variant="ghost" size="sm" onClick={() => setOpen(true)}>
            Review
          </Button>
        </div>
      )}
      {/* Mounted even when the line goes away, so a vote that clears it does not yank the sheet. */}
      <MembershipSheet open={open} onOpenChange={setOpen} />
    </>
  )
}
