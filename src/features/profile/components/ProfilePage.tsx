import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Card, CardHeader, CardTitle } from '@/components/ui/card'
import { SignOutButton } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { useProfile } from '../hooks/use-profile'
import { DisplayNameForm } from './DisplayNameForm'
import { PreferencesCard } from './PreferencesCard'

/** The profile page: the display name, preferences, the privacy line and sign-out. */
export function ProfilePage() {
  return (
    <>
      <PageHeader
        eyebrow="Your account"
        title="Profile"
        subtitle="The public-facing version of your ongoing renovation project."
      />
      <div className="grid gap-[15px] md:gap-[19px]">
        <DisplayNameCard />
        <PreferencesCard />
        <Card>
          <CardHeader>
            <CardTitle>Privacy</CardTitle>
          </CardHeader>
          <p className="subtitle">
            Your email and private account details are never displayed to group members.
          </p>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Session</CardTitle>
          </CardHeader>
          <div className="flex items-center justify-between gap-4">
            <p className="subtitle text-[12px]">Sign out ends the session on this device.</p>
            <SignOutButton />
          </div>
        </Card>
      </div>
    </>
  )
}

function DisplayNameCard() {
  const profile = useProfile()
  // Decide on the data first: a failed background refresh keeps the last known name on screen.
  if (!profile.data) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Display name</CardTitle>
        </CardHeader>
        {profile.isError ? (
          <ErrorState
            as="h3"
            title="Your name couldn't be loaded"
            message={toAppError(profile.error).message}
            onRetry={() => void profile.refetch()}
          />
        ) : (
          <LoadingState label="Loading your profile…" />
        )}
      </Card>
    )
  }
  return (
    <Card>
      <CardHeader>
        <CardTitle>Display name</CardTitle>
      </CardHeader>
      <DisplayNameForm initialName={profile.data.displayName} />
    </Card>
  )
}
