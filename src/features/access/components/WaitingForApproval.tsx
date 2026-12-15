import { Hourglass } from 'lucide-react'
import { EmptyState } from '@/components/common/EmptyState'
import { CenteredPage } from '@/components/layout/CenteredPage'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { SignOutButton } from '@/features/auth'

type WaitingForApprovalProps = {
  onCheckAgain: () => void
  /** True while a check is running. */
  checking?: boolean
}

/**
 * What a signed-in person who is not (yet) a member sees. It shows no group data and no member
 * names: only calm copy, a way to check again, and sign out.
 */
export function WaitingForApproval({ onCheckAgain, checking = false }: WaitingForApprovalProps) {
  return (
    <CenteredPage>
      <Card className="w-full">
        <EmptyState
          as="h1"
          icon={Hourglass}
          title="Waiting for approval"
          description="Your account is ready. You will see the app once you are admitted. Check back later."
          action={
            <Button variant="secondary" size="sm" onClick={onCheckAgain} disabled={checking}>
              {checking ? 'Checking…' : 'Check again'}
            </Button>
          }
        />
        <div className="flex justify-center pb-3">
          <SignOutButton />
        </div>
      </Card>
    </CenteredPage>
  )
}
