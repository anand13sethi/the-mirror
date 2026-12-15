import { FormAlert } from '@/components/common/FormAlert'
import { PageHeader } from '@/components/layout/PageHeader'
import { useAccess } from '@/features/access'
import { toAppError } from '@/lib/errors'
import { useGhostAction, useGhostMembers, useGhostPosts, useGhostWaiting } from '../hooks/use-ghost'
import type { GhostAction, PostKind } from '../types'
import { ConfirmableAction } from './ConfirmableAction'
import { ListCard } from './ListCard'
import { formatDate, formatDateTime } from './format'

const KIND_LABEL: Record<PostKind, string> = {
  update: 'Update',
  showing_off: 'Showing off',
  checkin: 'Check-in',
}

/**
 * The Ghost's console at /ghost: members and accounts, and recent posts. Only the Ghost sees it
 * (the route guard shows everyone else nothing, and this component renders nothing for anyone who
 * is not an admin). Names and dates only, never emails. Every change is checked by the database.
 */
export function GhostConsole() {
  const access = useAccess()
  const isAdmin = access.data?.isAdmin === true
  const members = useGhostMembers(isAdmin)
  const waiting = useGhostWaiting(isAdmin)
  const posts = useGhostPosts(isAdmin)
  const action = useGhostAction()

  if (!isAdmin) return null

  const busy = action.isPending
  const run = (next: GhostAction) => action.mutate(next)

  return (
    <>
      <PageHeader
        title="Members and accounts"
        subtitle="Who is in the group, who is waiting to be let in, and the latest posts."
      />
      {action.isError && (
        <FormAlert className="mb-[15px]" message={toAppError(action.error).message} />
      )}
      <div className="grid gap-[15px] md:grid-cols-2 md:gap-[19px]">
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
              <span className="min-w-0">
                <span className="block truncate text-[14px] font-semibold">{post.authorName}</span>
                <span className="subtitle block text-[12px]">
                  {KIND_LABEL[post.kind]} · {formatDateTime(post.createdAt)}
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
      </div>
    </>
  )
}
