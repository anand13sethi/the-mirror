import { Inbox, Loader2, SearchX } from 'lucide-react'
import { useCallback, useState } from 'react'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { useMembers } from '@/features/membership'
import { PendingRatings } from '@/features/ratings'
import { toAppError } from '@/lib/errors'
import { useOnline } from '@/lib/use-online'
import { cn } from '@/lib/utils'
import { pinRecap, uniquePosts } from '../feed-list'
import { isFiltered } from '../filters'
import { useFeedActions, useFeedPosts } from '../hooks/use-feed'
import { NO_FILTERS, type FeedFilters } from '../types'
import { FeedFilterBar } from './FeedFilterBar'
import { PostCard } from './PostCard'

type FeedProps = {
  className?: string
}

const TITLE = 'From the circle'
const PLACEHOLDER_TEXT = 'Updates from the group will show here.'

/**
 * The group's posts on Home, newest first, 20 at a time, narrowed by search, category or member
 * when asked. Reactions, comments and votes are for members; the Ghost reads. Nothing here shows an
 * email or a rating. The buttons are a convenience: the database checks who may do what.
 */
export function Feed({ className }: FeedProps) {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  const [filters, setFilters] = useState<FeedFilters>(NO_FILTERS)
  const posts = useFeedPosts(allowed, filters)
  const members = useMembers(allowed)
  const { toggleReaction, removePost, resignPhoto } = useFeedActions()
  const online = useOnline()
  const userId = user?.id ?? null
  // One function for every card, so a memoised card re-renders only when its own post changes.
  const onDelete = useCallback((postId: string) => void removePost(postId), [removePost])
  const onPhotoError = useCallback(
    (postId: string, photoPath: string | null) => void resignPhoto(postId, photoPath),
    [resignPhoto],
  )

  // Without a backend there is nothing to read: show the empty state and call nothing.
  if (!isConfigured) return <EmptyFeed className={className} />
  // Decide on the data first, as the access gate does: a failed background refresh keeps the last
  // known answer.
  if (!role) {
    if (access.isError) {
      return (
        <Card variant="soft" className={className}>
          <ErrorState
            as="h2"
            title={TITLE}
            message={toAppError(access.error).message}
            onRetry={() => void access.refetch()}
          />
        </Card>
      )
    }
    return <LoadingFeed className={className} />
  }
  if (!canEnter(role)) return <EmptyFeed className={className} />

  const filtered = isFiltered(filters)
  const list = posts.data ? uniquePosts(posts.data.pages) : []
  // "Now" is when the feed was last read, which is as fresh as the list itself.
  const shown = filtered ? list : pinRecap(list, posts.dataUpdatedAt)

  return (
    <section aria-labelledby="feed-heading" className={className}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="feed-heading" className="mb-0">
          {TITLE}
        </h2>
        <span className="eyebrow">Newest first</span>
      </div>
      <div className="grid gap-5">
        <FeedFilterBar filters={filters} onChange={setFilters} members={members.data ?? []} />
        {!filtered && <PendingRatings enabled={role.isMember} />}
        {!posts.data ? (
          posts.isError ? (
            <Card variant="soft">
              <ErrorState
                as="h3"
                title="The feed"
                message={toAppError(posts.error).message}
                onRetry={() => void posts.refetch()}
              />
            </Card>
          ) : (
            <LoadingCards />
          )
        ) : shown.length === 0 ? (
          <Card variant="soft">
            {filtered ? (
              <EmptyState
                as="h3"
                icon={SearchX}
                title="Nothing matches"
                description="Try other words, or clear the filters."
                action={
                  <Button type="button" variant="secondary" onClick={() => setFilters(NO_FILTERS)}>
                    Clear filters
                  </Button>
                }
              />
            ) : (
              <EmptyState
                as="h3"
                icon={Inbox}
                title="No posts yet"
                description="Share an update and it will show up here."
              />
            )}
          </Card>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 sm:gap-6">
            {shown.map((post) => (
              <li
                key={post.id}
                id={`post-${post.id}`}
                className={cn('scroll-mt-20', post.kind === 'recap' && 'sm:col-span-2')}
              >
                <PostCard
                  post={post}
                  userId={userId}
                  canInteract={role.isMember}
                  isAdmin={role.isAdmin}
                  online={online}
                  onReact={toggleReaction}
                  onDelete={onDelete}
                  onPhotoError={onPhotoError}
                />
              </li>
            ))}
          </ul>
        )}
        {posts.hasNextPage && (
          <div className="flex justify-center">
            <Button
              type="button"
              variant="secondary"
              disabled={posts.isFetchingNextPage}
              aria-busy={posts.isFetchingNextPage}
              onClick={() => void posts.fetchNextPage()}
            >
              {posts.isFetchingNextPage ? (
                <>
                  <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
                  Loading…
                </>
              ) : (
                'Load more'
              )}
            </Button>
          </div>
        )}
      </div>
    </section>
  )
}

function EmptyFeed({ className }: { className?: string }) {
  return (
    <Card variant="soft" className={className}>
      <EmptyState as="h2" icon={Inbox} title={TITLE} description={PLACEHOLDER_TEXT} />
    </Card>
  )
}

/** Still placeholder cards of the size of a text card, the most common, so the page does not jump. */
function LoadingCards() {
  return (
    <div role="status" className="grid gap-5 sm:grid-cols-2 sm:gap-6">
      <span className="sr-only">Loading the feed…</span>
      {[0, 1, 2, 3].map((key) => (
        <div
          key={key}
          aria-hidden="true"
          className={cn('h-[236px] surface-soft sm:h-[240px]', key > 1 && 'hidden sm:block')}
        />
      ))}
    </div>
  )
}

function LoadingFeed({ className }: { className?: string }) {
  return (
    <section aria-labelledby="feed-heading" className={className}>
      <h2 id="feed-heading">{TITLE}</h2>
      <LoadingCards />
    </section>
  )
}
