import { Vote } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { LoadingState } from '@/components/common/LoadingState'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import {
  useMembers,
  useMembershipAction,
  useProposals,
  useWaitingAccounts,
} from '../hooks/use-membership'
import type { MembershipAction } from '../types'
import { MemberList } from './MemberList'
import { ProposalList } from './ProposalList'
import { WaitingList } from './WaitingList'

const PLACEHOLDER = {
  title: 'Membership',
  description: 'Proposals and votes will show here.',
}

/**
 * Membership by proposal and vote, on Home. Members see who is waiting for approval and the open
 * proposals, propose someone, and vote. The Ghost sees the same card, with Admit and Remove
 * instead of voting. Names only, never emails. The buttons are a convenience: the database checks
 * who may do what.
 */
export function MembershipCard() {
  const { status, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  const isAdmin = role?.isAdmin === true

  const waiting = useWaitingAccounts(allowed)
  const proposals = useProposals(allowed)
  const members = useMembers(allowed && isAdmin)
  const action = useMembershipAction()

  // Without a backend there is nothing to ask: show the empty state and call nothing.
  if (!isConfigured) return <Placeholder />
  // Decide on the data first, as the access gate does: a failed background refresh keeps the last
  // known answer.
  if (!role) {
    if (access.isError) {
      return <Failure error={access.error} onRetry={() => void access.refetch()} />
    }
    return <Pending />
  }
  if (!canEnter(role)) return <Placeholder />

  const queries = [waiting, proposals, ...(isAdmin ? [members] : [])]
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return (
      <Failure
        error={failed.error}
        onRetry={() => void Promise.all(queries.filter((q) => q.isError).map((q) => q.refetch()))}
      />
    )
  }
  if (queries.some((query) => !query.data)) return <Pending />

  const waitingList = waiting.data ?? []
  const proposalList = proposals.data ?? []
  const memberList = members.data ?? []
  if (waitingList.length === 0 && proposalList.length === 0 && memberList.length === 0) {
    return (
      <Card>
        <EmptyState
          as="h2"
          icon={Vote}
          title="Membership"
          description="No one is waiting for approval and there are no proposals."
        />
      </Card>
    )
  }

  const busy = action.isPending
  const run = (next: MembershipAction) => action.mutate(next)
  const pending = proposalList.filter((proposal) => proposal.status === 'pending')
  const decided = proposalList.filter((proposal) => proposal.status !== 'pending')
  const canVote = role.isMember

  return (
    <Card>
      <CardHeader>
        <CardTitle>Membership</CardTitle>
      </CardHeader>
      <div className="grid gap-5">
        {action.isError && <FormAlert message={toAppError(action.error).message} />}
        <WaitingList
          accounts={waitingList}
          canPropose={role.isMember}
          canAdmit={isAdmin}
          busy={busy}
          onPropose={(candidateId) => run({ type: 'propose', candidateId })}
          onAdmit={(userId) => run({ type: 'admit', userId })}
        />
        <ProposalList
          title="Proposals"
          emptyText="No open proposals."
          proposals={pending}
          canVote={canVote}
          busy={busy}
          onVote={(proposalId, yes) => run({ type: 'vote', proposalId, yes })}
        />
        {decided.length > 0 && (
          <ProposalList
            title="Recent decisions"
            proposals={decided}
            canVote={canVote}
            busy={busy}
            onVote={(proposalId, yes) => run({ type: 'vote', proposalId, yes })}
          />
        )}
        {isAdmin && (
          <MemberList
            members={memberList}
            busy={busy}
            onRemove={(userId) => run({ type: 'remove', userId })}
          />
        )}
      </div>
    </Card>
  )
}

function Placeholder() {
  return (
    <Card>
      <EmptyState
        as="h2"
        icon={Vote}
        title={PLACEHOLDER.title}
        description={PLACEHOLDER.description}
      />
    </Card>
  )
}

function Pending() {
  return (
    <Card>
      <CardHeader>
        <CardTitle>Membership</CardTitle>
      </CardHeader>
      <LoadingState label="Loading membership…" />
    </Card>
  )
}

function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <Card>
      <ErrorState
        as="h2"
        title="Membership"
        message={toAppError(error).message}
        onRetry={onRetry}
      />
    </Card>
  )
}
