import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import type { MemberSummary, PokeTarget } from '../types'
import { ListHeading } from './ListHeading'

type MemberListProps = {
  members: (MemberSummary | PokeTarget)[]
  busy: boolean
  /** The Ghost's Remove. Left out for a member. */
  onRemove?: (userId: string) => void
  /** A member's Poke, shown for friends who have not checked in today. Left out for the Ghost. */
  onPoke?: (userId: string) => void
}

/**
 * The list of members. The Ghost gets Remove, which asks once more before it acts. A member gets Poke
 * next to each friend who has not checked in today (and "Poked" once they have nudged them, "Checked
 * in" for the rest). The Ghost reads but cannot poke, and a member cannot remove anyone: the database
 * decides, these buttons only ask.
 */
export function MemberList({ members, busy, onRemove, onPoke }: MemberListProps) {
  const [confirming, setConfirming] = useState<string | null>(null)
  const headingId = useId()
  return (
    <section aria-labelledby={headingId}>
      <ListHeading id={headingId}>Members</ListHeading>
      {members.length === 0 ? (
        <p className="subtitle">No members yet.</p>
      ) : (
        <ul className="divide-y divide-border">
          {members.map((member) => (
            <li key={member.id} className="flex items-center justify-between gap-3 py-3">
              <span className="min-w-0 truncate text-[15px] font-semibold">
                {member.displayName}
              </span>
              {onPoke && 'checkedInToday' in member && (
                <PokeControl member={member} busy={busy} onPoke={onPoke} />
              )}
              {onRemove &&
                (confirming === member.id ? (
                  <span className="flex shrink-0 items-center gap-2">
                    <Button
                      size="sm"
                      variant="destructive"
                      disabled={busy}
                      aria-label={`Confirm remove ${member.displayName}`}
                      onClick={() => {
                        setConfirming(null)
                        onRemove(member.id)
                      }}
                    >
                      Confirm
                    </Button>
                    <Button size="sm" variant="ghost" onClick={() => setConfirming(null)}>
                      Cancel
                    </Button>
                  </span>
                ) : (
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={busy}
                    aria-label={`Remove ${member.displayName}`}
                    onClick={() => setConfirming(member.id)}
                  >
                    Remove
                  </Button>
                ))}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

type PokeControlProps = {
  member: PokeTarget
  busy: boolean
  onPoke: (userId: string) => void
}

function PokeControl({ member, busy, onPoke }: PokeControlProps) {
  if (member.checkedInToday) {
    return <span className="subtitle shrink-0 text-[13px]">Checked in</span>
  }
  if (member.pokedToday) {
    return <span className="subtitle shrink-0 text-[13px]">Poked today</span>
  }
  return (
    <Button
      size="sm"
      variant="secondary"
      disabled={busy}
      aria-label={`Poke ${member.displayName}`}
      onClick={() => onPoke(member.id)}
    >
      Poke
    </Button>
  )
}
