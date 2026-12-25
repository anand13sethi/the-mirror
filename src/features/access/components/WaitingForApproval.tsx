import { Hourglass } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { CenteredPage } from '@/components/layout/CenteredPage'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SignOutButton, useAuth } from '@/features/auth'

type WaitingForApprovalProps = {
  onCheckAgain: () => void
  /** True while a check is running. */
  checking?: boolean
}

/**
 * What a signed-in person who is not (yet) a member sees. It shows no group data and no member
 * names: only calm copy, a way to check again, and sign out. The name shown is the one they signed
 * up with, which is their profile name: nobody can rename before being admitted.
 */
export function WaitingForApproval({ onCheckAgain, checking = false }: WaitingForApprovalProps) {
  const { user } = useAuth()
  const name = user?.displayName || 'Member'
  return (
    <CenteredPage>
      <Card className="w-full">
        <EmptyState
          as="h1"
          icon={Hourglass}
          title="Waiting for approval"
          description={`Your friends will see you as ${name}. Ask a member to propose you.`}
          action={
            <Button variant="secondary" size="sm" onClick={onCheckAgain} disabled={checking}>
              {checking ? 'Checking…' : 'Check again'}
            </Button>
          }
        />
        <p className="subtitle px-6 pb-3 text-center text-[13px]">
          Tip: add The Mirror to your Home Screen to open it like an app.
        </p>
        <div className="flex justify-center pb-3">
          <SignOutButton />
        </div>
      </Card>
    </CenteredPage>
  )
}
