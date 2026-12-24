import { Suspense, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'
import { PageHeader } from '@/components/layout/PageHeader'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAccess } from '@/features/access'
import { SignOutButton } from '@/features/auth'
import { MembershipSheet } from '@/features/membership'
import { NotificationsSection } from '@/features/notifications'
import { ExportSection, GoalSection } from '@/features/progress'
import { toAppError } from '@/lib/errors'
import { useProfile } from '../hooks/use-profile'
import { ProfileHero } from './ProfileHero'

/**
 * The profile page, kept short on purpose: who you are, one way to invite someone good, and the
 * account (status, sign-out, the privacy line). Notification settings live behind the bell.
 */
export function ProfilePage() {
  return (
    <div className="grid gap-8 md:gap-10">
      <Identity />
      <MemberOnly>
        <GoalSection />
      </MemberOnly>
      <div className="grid gap-8 md:grid-cols-2 md:gap-6">
        <div className="grid content-start gap-8 md:gap-10">
          <InviteSection />
          <NotificationsSection />
        </div>
        <AccountSection />
      </div>
      <MemberOnly>
        <ExportSection />
      </MemberOnly>
    </div>
  )
}

/** The goal and the export are the member's own; the database refuses them to anyone else. */
function MemberOnly({ children }: { children: ReactNode }) {
  if (useAccess().data?.isMember !== true) return null
  // The sections are fetched when they are first shown, not with the rest of the page.
  return <Suspense fallback={<LoadingState label="Loading…" />}>{children}</Suspense>
}

function Identity() {
  const profile = useProfile()
  // Decide on the data first: a failed background refresh keeps the last known name on screen.
  if (profile.data) return <ProfileHero profile={profile.data} />
  return (
    <>
      <PageHeader title="Profile" className="mb-0 sm:mb-0" />
      <Card>
        {profile.isError ? (
          <ErrorState
            as="h2"
            title="Your profile couldn't be loaded"
            message={toAppError(profile.error).message}
            onRetry={() => void profile.refetch()}
            className="px-0 py-4"
          />
        ) : (
          <LoadingState label="Loading your profile…" />
        )}
      </Card>
    </>
  )
}

/**
 * The circle sheet is part of the address (`/profile?circle=1`), so a proposal or decision
 * notification can open it, and Back closes it.
 */
function InviteSection() {
  const [params, setParams] = useSearchParams()
  const open = params.get('circle') === '1'
  const setOpen = (next: boolean) =>
    setParams(
      (previous) => {
        const updated = new URLSearchParams(previous)
        if (next) updated.set('circle', '1')
        else updated.delete('circle')
        return updated
      },
      { replace: !next },
    )
  return (
    <Card variant="soft" className="flex flex-col items-start gap-4">
      <div>
        <h2 className="mb-1">Invite someone good.</h2>
        <p className="subtitle text-[15px]">
          Invitations still follow group approval: they sign up, the circle votes.
        </p>
      </div>
      <Button onClick={() => setOpen(true)}>Start an invite</Button>
      <MembershipSheet open={open} onOpenChange={setOpen} />
    </Card>
  )
}

/** What the viewer is, in plain words. Never the word "Ghost". Nothing while unknown or for neither. */
function statusLabel(role: { isMember: boolean; isAdmin: boolean } | undefined) {
  if (role?.isMember) return 'Active member'
  if (role?.isAdmin) return 'Administrator'
  return null
}

function AccountSection() {
  const status = statusLabel(useAccess().data)
  return (
    <section aria-labelledby="account-heading" className="grid content-start gap-4">
      <h2 id="account-heading" className="mb-0">
        Account
      </h2>
      {status && (
        <div className="flex items-center justify-between gap-3 border-y border-border py-3.5">
          <span className="text-[15px]">Membership</span>
          <span className="text-[15px] font-semibold">{status}</span>
        </div>
      )}
      <SignOutButton />
      <p className="subtitle text-[13px]">
        Your email and private account details are never shown to the group.
      </p>
    </section>
  )
}
