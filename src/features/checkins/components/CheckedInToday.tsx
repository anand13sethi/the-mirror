import { Check } from 'lucide-react'
import { Avatar } from '@/components/ui/avatar'
import { useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { useCheckedInToday } from '../hooks/use-checkins'
import { useIstToday } from '../hooks/use-ist-today'

/**
 * Who has saved today's check-in: the members' avatars, each with a tick once they have. Names and
 * a yes or no, never a value. Members and the Ghost see it (the check-in post in the feed already
 * shows the same fact); it renders nothing for anyone else, while loading, or if the read fails,
 * because it is a nicety and never worth an error on Home.
 */
export function CheckedInToday({ className }: { className?: string }) {
  const { isConfigured, user } = useAuth()
  const access = useAccess()
  const today = useIstToday()
  const enabled =
    isConfigured &&
    user !== null &&
    (access.data?.isMember === true || access.data?.isAdmin === true)
  const members = useCheckedInToday(enabled, today)

  if (!enabled || !members.data || members.data.length === 0) return null

  const done = members.data.filter((member) => member.checkedIn).length
  return (
    <section aria-labelledby="checked-in-heading" className={className}>
      <div className="flex flex-wrap items-center gap-x-5 gap-y-3">
        <h2 id="checked-in-heading" className="mb-0 eyebrow text-[11px] font-semibold">
          Checked in today
        </h2>
        <ul className="flex flex-wrap items-center gap-3">
          {members.data.map((member) => (
            <li key={member.userId} className="relative">
              <Avatar
                name={member.displayName}
                aria-label={`${member.displayName}: ${member.checkedIn ? 'checked in' : 'not yet'}`}
                size="sm"
                className={member.checkedIn ? undefined : 'opacity-45'}
              />
              {member.checkedIn && (
                <span
                  aria-hidden="true"
                  className="absolute -right-1 -bottom-1 grid size-4 place-items-center rounded-full bg-moss text-primary-foreground ring-2 ring-background"
                >
                  <Check className="size-2.5" strokeWidth={3} />
                </span>
              )}
            </li>
          ))}
        </ul>
        <p className="text-[13px] text-muted-foreground">{`${done} of ${members.data.length}`}</p>
      </div>
    </section>
  )
}
