import { useId } from 'react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import type { Proposal } from '../types'

type ProposalListProps = {
  title: string
  emptyText?: string
  proposals: Proposal[]
  /** Only members vote; the Ghost sees the counts without the buttons. */
  canVote: boolean
  busy: boolean
  onVote: (proposalId: string, yes: boolean) => void
}

export function ProposalList({
  title,
  emptyText,
  proposals,
  canVote,
  busy,
  onVote,
}: ProposalListProps) {
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId} className="mb-2 text-[13px]">
        {title}
      </h3>
      {proposals.length === 0 ? (
        <p className="subtitle">{emptyText}</p>
      ) : (
        <ul className="grid gap-3">
          {proposals.map((proposal) => (
            <ProposalRow
              key={proposal.id}
              proposal={proposal}
              canVote={canVote}
              busy={busy}
              onVote={onVote}
            />
          ))}
        </ul>
      )}
    </section>
  )
}

const DECISION_LABEL = { approved: 'Admitted', rejected: 'Not admitted' } as const
const DIRECT_LABEL = 'Admitted by an admin'

function decisionLabel(proposal: Proposal) {
  if (proposal.status === 'pending') return null
  if (proposal.status === 'approved' && proposal.admittedDirectly) return DIRECT_LABEL
  return DECISION_LABEL[proposal.status]
}

function ProposalRow({
  proposal,
  canVote,
  busy,
  onVote,
}: {
  proposal: Proposal
  canVote: boolean
  busy: boolean
  onVote: ProposalListProps['onVote']
}) {
  const decided = proposal.status !== 'pending'
  return (
    <li className="grid gap-2">
      <div className="flex items-center justify-between gap-3">
        <span className="min-w-0 truncate text-[14px] font-semibold">{proposal.candidateName}</span>
        {decided && (
          <Badge variant={proposal.status === 'approved' ? 'success' : 'neutral'}>
            {decisionLabel(proposal)}
          </Badge>
        )}
      </div>
      <p className="subtitle">
        Proposed by {proposal.proposerName ?? 'a former member'} · Yes {proposal.yesCount} · No{' '}
        {proposal.noCount}
      </p>
      {canVote && (
        <div className="flex gap-2">
          <Button
            size="sm"
            variant={proposal.myVote === true ? 'default' : 'secondary'}
            aria-pressed={proposal.myVote === true}
            aria-label={`Vote yes for ${proposal.candidateName}`}
            disabled={decided || busy}
            onClick={() => onVote(proposal.id, true)}
          >
            Yes
          </Button>
          <Button
            size="sm"
            variant={proposal.myVote === false ? 'default' : 'secondary'}
            aria-pressed={proposal.myVote === false}
            aria-label={`Vote no for ${proposal.candidateName}`}
            disabled={decided || busy}
            onClick={() => onVote(proposal.id, false)}
          >
            No
          </Button>
        </div>
      )}
    </li>
  )
}
