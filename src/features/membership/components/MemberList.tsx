import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { MemberSummary } from '../types'
import { ListHeading } from './ListHeading'

type MemberListProps = {
  members: MemberSummary[]
  busy: boolean
  onRemove: (userId: string) => void
}

/** The admin's list of members, each with Remove. Removing asks once more before it acts. */
export function MemberList({ members, busy, onRemove }: MemberListProps) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <ListHeading id={headingId}>Members</ListHeading>
      {members.length === 0 ? (
        <p className="subtitle">No members yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 truncate text-[15px] font-semibold">
                {member.displayName}
              </span>
              {confirming === member.id ? (
                <span className="flex shrink-0 items-center gap-2">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={busy}
                    aria-label={`Confirm remove ${member.displayName}`}
                    onClick={() => {
                      setConfirming(null)
                      onRemove(member.id)
                    }}
                  >
                    Confirm
                  </Button>
                  <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                    Cancel
                  </Button>
                </span>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  disabled={busy}
                  aria-label={`Remove ${member.displayName}`}
                  onClick={() => setConfirming(member.id)}
                >
                  Remove
                </Button>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
