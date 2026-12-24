import { FormAlert } from '@/components/common/FormAlert'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { toast } from 'sonner'
import { toAppError } from '@/lib/errors'
import { useMembershipGate } from '../hooks/use-membership-gate'
import {
  useMembers,
  useMembershipAction,
  usePokeTargets,
  useProposals,
  useWaitingAccounts,
} from '../hooks/use-membership'
import type { MembershipAction } from '../types'
import { InviteBlock } from './InviteBlock'
import { MemberList } from './MemberList'
import { ProposalList } from './ProposalList'
import { WaitingList } from './WaitingList'

type MembershipSheetProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
}

const SUCCESS: Record<MembershipAction['type'], string> = {
  propose: 'Proposed. Now the circle decides.',
  vote: 'Vote recorded.',
  admit: 'Admitted.',
  remove: 'Removed.',
  poke: 'Poked. They have been told.',
}

/**
 * The circle: how to invite someone, who is waiting, the open votes, recent decisions and, for the
 * admin, admit and remove. Names only, never emails. The buttons are a convenience: the database
 * checks who may do what. Reads start only once the sheet is open (its body is not mounted before).
 */
export function MembershipSheet({ open, onOpenChange }: MembershipSheetProps) {
  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        width="lg"
        title="The circle"
        description="Who is at the door, and how the circle voted."
      >
        <div className="grid gap-7">
          <InviteBlock />
          <CircleBody />
        </div>
      </SheetContent>
    </Sheet>
  )
}

function CircleBody() {
  const { isConfigured, access, role, allowed, isAdmin, isMember } = useMembershipGate()
  const waiting = useWaitingAccounts(allowed)
  const proposals = useProposals(allowed)
  const members = useMembers(allowed && isAdmin)
  const pokeTargets = usePokeTargets(allowed && isMember)
  const action = useMembershipAction()

  // Without a backend, or for someone outside the group, there is nothing to ask.
  if (!isConfigured || (role && !allowed)) {
    return <p className="subtitle">Proposals and votes will show here.</p>
  }
  // Decide on the data first, as the access gate does: a failed background refresh keeps the last
  // known answer.
  if (!role) {
    if (access.isError) {
      return <Failure error={access.error} onRetry={() => void access.refetch()} />
    }
    return <LoadingState label="Loading membership…" />
  }

  const queries = [
    waiting,
    proposals,
    ...(isAdmin ? [members] : []),
    ...(isMember ? [pokeTargets] : []),
  ]
  const failed = queries.find((query) => query.isError)
  if (failed) {
    return (
      <Failure
        error={failed.error}
        onRetry={() => void Promise.all(queries.filter((q) => q.isError).map((q) => q.refetch()))}
      />
    )
  }
  if (queries.some((query) => !query.data)) return <LoadingState label="Loading membership…" />

  const waitingList = waiting.data ?? []
  const proposalList = proposals.data ?? []
  const memberList = members.data ?? []
  const friends = pokeTargets.data ?? []
  if (
    waitingList.length === 0 &&
    proposalList.length === 0 &&
    memberList.length === 0 &&
    friends.length === 0
  ) {
    return <p className="subtitle">No one is waiting for approval and there are no proposals.</p>
  }

  const busy = action.isPending
  const run = (next: MembershipAction) =>
    action.mutate(next, { onSuccess: () => toast(SUCCESS[next.type]) })
  const pending = proposalList.filter((proposal) => proposal.status === 'pending')
  const decided = proposalList.filter((proposal) => proposal.status !== 'pending')

  return (
    <div className="grid gap-7">
      {action.isError && <FormAlert message={toAppError(action.error).message} />}
      <WaitingList
        accounts={waitingList}
        canPropose={isMember}
        canAdmit={isAdmin}
        busy={busy}
        onPropose={(candidateId) => run({ type: 'propose', candidateId })}
        onAdmit={(userId) => run({ type: 'admit', userId })}
      />
      <ProposalList
        title="Proposals"
        emptyText="No open proposals."
        proposals={pending}
        canVote={isMember}
        busy={busy}
        onVote={(proposalId, yes) => run({ type: 'vote', proposalId, yes })}
      />
      {decided.length > 0 && (
        <ProposalList
          title="Recent decisions"
          proposals={decided}
          canVote={isMember}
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
      {isMember && (
        <MemberList
          members={friends}
          busy={busy}
          onPoke={(targetId) => run({ type: 'poke', targetId })}
        />
      )}
    </div>
  )
}

function Failure({ error, onRetry }: { error: unknown; onRetry: () => void }) {
  return (
    <ErrorState
      as="h3"
      title="The circle couldn't be loaded"
      message={toAppError(error).message}
      onRetry={onRetry}
      className="px-0 py-6"
    />
  )
}
