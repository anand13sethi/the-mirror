import { FormAlert } from '@/components/common/FormAlert'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAccess } from '@/features/access'
import { toAppError } from '@/lib/errors'
import {
  useGhostAction,
  useGhostActions,
  useGhostMembers,
  useGhostMissedWeeks,
  useGhostOverview,
  useGhostPosts,
  useGhostWaiting,
} from '../hooks/use-ghost'
import type { AdminActionEntry, GhostAction, MemberActivity, PostKind } from '../types'
import { ConfirmableAction } from '@/components/common/ConfirmableAction'
import { ListCard } from './ListCard'
import { formatDate, formatDateTime, formatDay } from './format'

const KIND_LABEL: Record<PostKind, string> = {
  update: 'Update',
  showing_off: 'Showing off',
  checkin: 'Check-in',
}

const SNIPPET_LENGTH = 120

function snippet(text: string): string {
  const flat = text.replace(/\s+/g, ' ').trim()
  return flat.length > SNIPPET_LENGTH ? `${flat.slice(0, SNIPPET_LENGTH).trimEnd()}…` : flat
}

/** One line of the admin log, in words. */
function describeAction(entry: AdminActionEntry): string {
  const who = entry.actorName ?? 'A former Ghost'
  switch (entry.action) {
    case 'admit':
      return `${who} admitted ${entry.target}`
    case 'remove':
      return `${who} removed ${entry.target}`
    case 'delete_post':
      return `${who} deleted a ${entry.target}`
    case 'publish_report':
      return `${who} published the report for the ${entry.target}`
  }
}

function MemberActivityRow({ member }: { member: MemberActivity }) {
  return (
    <span className="min-w-0">
      <span className="block truncate text-[14px] font-semibold">{member.displayName}</span>
      <span className="subtitle block text-[12px]">
        Last post {member.lastPostAt ? formatDateTime(member.lastPostAt) : 'never'} · Last check-in{' '}
        {member.lastCheckinDay ? formatDay(member.lastCheckinDay) : 'never'}
      </span>
      <span className="subtitle block text-[12px]">
        <span aria-label={`${member.checkinDays14} of the last 14 days checked in`}>
          {member.checkinDays14}/14 days checked in
        </span>
        {' · '}Notifications {member.notificationsOn ? 'on' : 'off'}
        {' · '}Phone push {member.pushEnabled ? 'set up' : 'not set up'}
      </span>
    </span>
  )
}

/**
 * The Ghost's console at /ghost: members and accounts, how each member is doing, missed weekly
 * reports, recent posts and a log of what the Ghost has done. Only the Ghost sees it
 * (the route guard shows everyone else nothing, and this component renders nothing for anyone who
 * is not an admin). Names, counts and dates only, never emails or body metrics. Every change is
 * checked by the database.
 */
export function GhostConsole() {
  const access = useAccess()
  const isAdmin = access.data?.isAdmin === true
  const members = useGhostMembers(isAdmin)
  const waiting = useGhostWaiting(isAdmin)
  const posts = useGhostPosts(isAdmin)
  const overview = useGhostOverview(isAdmin)
  const missedWeeks = useGhostMissedWeeks(isAdmin)
  const actions = useGhostActions(isAdmin)
  const action = useGhostAction()

  if (!isAdmin) return null

  const busy = action.isPending
  const run = (next: GhostAction) => action.mutate(next)

  return (
    <>
      <PageHeader
        title="Members and accounts"
        subtitle="Who is in the group, how they are doing, who is waiting to be let in, and the latest posts."
      />
      {action.isError && (
        <FormAlert className="mb-[15px]" message={toAppError(action.error).message} />
      )}
      <div className="grid gap-[15px] md:grid-cols-2 md:gap-[19px]">
        <ListCard
          title="How everyone is doing"
          emptyText="No one to show yet."
          query={overview}
          getKey={(member) => member.userId}
          className="md:col-span-2"
          renderItem={(member) => <MemberActivityRow member={member} />}
        />
        <ListCard
          title="Missed weekly reports"
          emptyText="No weekly report is missing."
          query={missedWeeks}
          getKey={(week) => week}
          renderItem={(week) => (
            <>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">
                  Week of {formatDay(week)}
                </span>
                <span className="subtitle block text-[12px]">Not published</span>
              </span>
              <ConfirmableAction
                label="Publish missed report"
                name={`week of ${formatDay(week)}`}
                prompt={`Publish the report for the week of ${formatDay(week)}? Members are notified.`}
                tone="neutral"
                busy={busy}
                onConfirm={() => run({ type: 'publish-report', week })}
              />
            </>
          )}
        />
        <ListCard
          title="Members"
          emptyText="No members yet."
          query={members}
          getKey={(member) => member.id}
          renderItem={(member) => (
            <>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">
                  {member.displayName}
                </span>
                <span className="subtitle block text-[12px]">
                  Joined {formatDate(member.joinedAt)}
                  {member.admittedByName ? ` · admitted by ${member.admittedByName}` : ''}
                </span>
              </span>
              <ConfirmableAction
                label="Remove"
                name={member.displayName}
                prompt={`Remove ${member.displayName}? They will lose access to the group until they are admitted again.`}
                busy={busy}
                onConfirm={() => run({ type: 'remove', userId: member.id })}
              />
            </>
          )}
        />
        <ListCard
          title="Waiting for approval"
          emptyText="No one is waiting."
          query={waiting}
          getKey={(account) => account.id}
          renderItem={(account) => (
            <>
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">
                  {account.displayName}
                </span>
                <span className="subtitle block text-[12px]">
                  Signed up {formatDateTime(account.signedUpAt)}
                </span>
              </span>
              <ConfirmableAction
                label="Admit"
                name={account.displayName}
                prompt={`Admit ${account.displayName}? They will see the group's posts and check-ins.`}
                tone="neutral"
                busy={busy}
                onConfirm={() => run({ type: 'admit', userId: account.id })}
              />
            </>
          )}
        />
        <ListCard
          title="Recent posts"
          emptyText="No posts yet."
          query={posts}
          getKey={(post) => post.id}
          className="md:col-span-2"
          renderItem={(post) => (
            <>
              <span className="flex min-w-0 flex-1 items-center gap-3">
                {post.photoUrl && (
                  <img
                    src={post.photoUrl}
                    alt={`Photo in the post by ${post.authorName}`}
                    loading="lazy"
                    className="size-12 shrink-0 rounded-md bg-soft object-cover"
                  />
                )}
                <span className="min-w-0">
                  <span className="block truncate text-[14px] font-semibold">
                    {post.authorName}
                  </span>
                  <span className="subtitle block text-[12px]">
                    {KIND_LABEL[post.kind]} · {formatDateTime(post.createdAt)}
                  </span>
                  {post.body && (
                    <span className="line-clamp-2 block text-[13px] break-words">
                      {snippet(post.body)}
                    </span>
                  )}
                </span>
              </span>
              <ConfirmableAction
                label="Delete"
                name={`post by ${post.authorName}`}
                prompt={`Delete this post by ${post.authorName}? This cannot be undone.`}
                busy={busy}
                onConfirm={() => run({ type: 'delete-post', postId: post.id })}
              />
            </>
          )}
        />
        <ListCard
          title="What the Ghost has done"
          emptyText="Nothing yet."
          query={actions}
          getKey={(entry) => entry.id}
          className="md:col-span-2"
          renderItem={(entry) => (
            <>
              <span className="min-w-0 text-[14px]">{describeAction(entry)}</span>
              <span className="subtitle shrink-0 text-[12px]">
                {formatDateTime(entry.createdAt)}
              </span>
            </>
          )}
        />
      </div>
    </>
  )
}
