import { useId } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { WaitingAccount } from '../types'

type WaitingListProps = {
  accounts: WaitingAccount[]
  /** A member may propose someone who has no open proposal yet. */
  canPropose: boolean
  /** The Ghost may admit directly. */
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
      <h3 id={headingId} className="mb-2 text-[13px]">
        Waiting for approval
      </h3>
      {accounts.length === 0 ? (
        <p className="subtitle">No one is waiting.</p>
      ) : (
        <ul className="grid gap-2">
          {accounts.map((account) => (
            <li key={account.id} className="flex items-center justify-between gap-3">
              <span className="min-w-0 truncate text-[14px] font-semibold">
                {account.displayName}
              </span>
              <span className="flex shrink-0 items-center gap-2">
                {account.hasPendingProposal && <Badge>Proposed</Badge>}
                {canPropose && !account.hasPendingProposal && (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    aria-label={`Propose ${account.displayName}`}
                    onClick={() => onPropose(account.id)}
                  >
                    Propose
                  </Button>
                )}
                {canAdmit && (
                  <Button
                    size="sm"
                    disabled={busy}
                    aria-label={`Admit ${account.displayName}`}
                    onClick={() => onAdmit(account.id)}
                  >
                    Admit
                  </Button>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
