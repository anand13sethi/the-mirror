import { Link } from 'react-router'
import { BrandLockup } from '@/components/layout/BrandMark'
import { Avatar } from '@/components/ui/avatar'
import { useAuth } from '@/features/auth'
import { NotificationBell } from '@/features/notifications'

/**
 * The quiet header. Below the desktop breakpoint it carries the mark and wordmark on the left (the
 * sidebar has them on desktop); the profile avatar is always on the right. Nothing else competes.
 */
export function Topbar() {
  const { user } = useAuth()
  const name = user?.displayName ?? 'You'
  return (
    <header className="sticky top-0 z-(--z-topbar) flex h-(--topbar-height) items-center justify-between bg-background/90 px-(--gutter) backdrop-blur-md">
      {/* Hidden (and out of the tab order) on desktop, where the sidebar carries the brand. */}
      <Link
        to="/home"
        aria-label="The Mirror, home"
        className="-ml-1 inline-flex min-h-11 items-center rounded-lg px-1 md:invisible"
      >
        <BrandLockup />
      </Link>
      <div className="flex items-center gap-1">
        {/* Members only: the bell renders nothing for the Ghost or while the answer is unknown. */}
        <NotificationBell />
        {/* Initials only: the email is never shown here. */}
        <Link
          to="/profile"
          aria-label={`Your profile, ${name}`}
          className="grid size-11 place-items-center rounded-full"
        >
          <Avatar name={name} />
        </Link>
      </div>
    </header>
  )
}
