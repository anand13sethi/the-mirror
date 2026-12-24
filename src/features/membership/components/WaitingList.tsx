import { useId } from 'react'
import { Badge } from '@/components/ui/badge'
import { ConfirmableAction } from '@/components/common/ConfirmableAction'
import type { WaitingAccount } from '../types'
import { ListHeading } from './ListHeading'

/** Local date and time, e.g. "15 Dec, 6:40 PM". Invalid input shows nothing rather than a bad date. */
function formatSignup(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'at an unknown time'
  return date.toLocaleString(undefined, {
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

type WaitingListProps = {
  accounts: WaitingAccount[]
  /** A member may propose someone who has no open proposal yet. */
  canPropose: boolean
  /** The admin may admit directly. */
  canAdmit: boolean
  busy: boolean
  onPropose: (candidateId: string) => void
  onAdmit: (userId: string) => void
}

export function WaitingList({
  accounts,
  canPropose,
  canAdmit,
  busy,
  onPropose,
  onAdmit,
}: WaitingListProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <ListHeading id={headingId}>Waiting for approval</ListHeading>
      {accounts.length === 0 ? (
        <p className="subtitle">No one is waiting.</p>
      ) : (
        <ul className="divide-y divide-border">
          {accounts.map((account) => (
            <li key={account.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-semibold">
                  {account.displayName}
                </span>
                <time className="subtitle block text-[13px]" dateTime={account.signedUpAt}>
                  Signed up {formatSignup(account.signedUpAt)}
                </time>
              </span>
              <span className="flex min-w-0 flex-wrap items-center justify-end gap-2">
                {account.hasPendingProposal && <Badge>Proposed</Badge>}
                {canPropose && !account.hasPendingProposal && (
                  <ConfirmableAction
                    label="Propose"
                    name={account.displayName}
                    prompt={`Propose ${account.displayName}? The members vote on whether to admit them.`}
                    tone="neutral"
                    busy={busy}
                    onConfirm={() => onPropose(account.id)}
                  />
                )}
                {canAdmit && (
                  <ConfirmableAction
                    label="Admit"
                    name={account.displayName}
                    prompt={`Admit ${account.displayName}? They will see the group's posts and check-ins.`}
                    tone="neutral"
                    busy={busy}
                    onConfirm={() => onAdmit(account.id)}
                  />
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
