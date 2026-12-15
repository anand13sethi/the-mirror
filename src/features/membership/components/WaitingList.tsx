import { useId } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { WaitingAccount } from '../types'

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
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">
                  {account.displayName}
                </span>
                <time className="subtitle block text-[12px]" dateTime={account.signedUpAt}>
                  Signed up {formatSignup(account.signedUpAt)}
                </time>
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
