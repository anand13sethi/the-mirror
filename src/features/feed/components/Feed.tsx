import { Inbox, Loader2 } from 'lucide-react'
import { useRef } from 'react'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { canEnter, useAccess } from '@/features/access'
import { useAuth } from '@/features/auth'
import { PendingRatings, useRatingSummaries } from '@/features/ratings'
import { toAppError } from '@/lib/errors'
import { forgetSignedUrl } from '@/lib/signed-url-cache'
import { useFeedActions, useFeedPosts } from '../hooks/use-feed'
import type { FeedPage, FeedPost } from '../types'
import { PostCard } from './PostCard'

type FeedProps = {
  className?: string
}

const TITLE = 'From the circle'
const PLACEHOLDER_TEXT = 'Updates from the group will show here.'

/**
 * The group's posts on Home, newest first, 20 at a time. Reactions and comments are for members;
 * the Ghost reads. Nothing here shows an email or a rating. The buttons are a convenience: the
 * database checks who may do what.
 */
export function Feed({ className }: FeedProps) {
  const { user, status, isConfigured } = useAuth()
  const access = useAccess()
  const role = access.data
  const allowed = isConfigured && status === 'authenticated' && role !== undefined && canEnter(role)
  const posts = useFeedPosts(allowed)
  // Every Showing Off post on the pages loaded so far, read in one request (before any early return,
  // so the hooks run in the same order every time).
  const showingOffIds = (posts.data?.pages ?? [])
    .flatMap((page) => page.posts)
    .filter((post) => post.kind === 'showing_off')
    .map((post) => post.id)
  const ratingsBatch = useRatingSummaries(showingOffIds, allowed && showingOffIds.length > 0)
  // Settled means the batch is not being read any more: it has answered, failed, or was not needed.
  // Until then the rating panels wait, so they are not asked one by one.
  const ratingsReady = ratingsBatch.fetchStatus === 'idle'
  const { react, remove, toggleReaction } = useFeedActions()
  const photoRetries = useRef(new Set<string>())
  const userId = user?.id ?? null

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

  if (!posts.data) {
    if (posts.isError) {
      return (
        <Card variant="soft" className={className}>
          <ErrorState
            as="h2"
            title={TITLE}
            message={toAppError(posts.error).message}
            onRetry={() => void posts.refetch()}
          />
        </Card>
      )
    }
    return <LoadingFeed className={className} />
  }

  const list = uniquePosts(posts.data.pages)
  const actionError = react.error ?? remove.error ?? (posts.isError ? posts.error : null)
  // Only a delete holds the other controls: a reaction shows at once and never blocks the feed.
  const busy = remove.isPending

  // A signed link can expire while the page is open, or a request can fail. When a photo fails, its
  // cached link is forgotten and the feed is read again, once per post, so the next link is new.
  function retryPhoto(post: FeedPost) {
    if (!post.photoPath || photoRetries.current.has(post.id)) return
    photoRetries.current.add(post.id)
    if (userId) forgetSignedUrl(userId, post.photoPath)
    void posts.refetch()
  }

  return (
    <section aria-labelledby="feed-heading" className={className}>
      <div className="mb-4 flex items-baseline justify-between gap-3">
        <h2 id="feed-heading" className="mb-0">
          {TITLE}
        </h2>
        <span className="eyebrow">Newest first</span>
      </div>
      <div className="grid gap-5">
        <PendingRatings
          enabled={role.isMember}
          loadedPostIds={new Set(list.map((post) => post.id))}
        />
        {actionError && <FormAlert message={toAppError(actionError).message} />}
        {list.length === 0 ? (
          <Card variant="soft">
            <EmptyState
              as="h3"
              icon={Inbox}
              title="No posts yet"
              description="Share an update and it will show up here."
            />
          </Card>
        ) : (
          <ul className="grid gap-5 sm:grid-cols-2 sm:gap-6">
            {list.map((post) => (
              <li key={post.id} id={`post-${post.id}`} className="scroll-mt-20">
                <PostCard
                  post={post}
                  userId={userId}
                  canInteract={role.isMember}
                  ratingsReady={ratingsReady}
                  busy={busy}
                  onReact={(emoji, on) => {
                    remove.reset()
                    toggleReaction(post.id, emoji, on)
                  }}
                  onDelete={() => {
                    react.reset()
                    remove.mutate(post)
                  }}
                  onPhotoError={() => retryPhoto(post)}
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

/** Pages can overlap when a new post arrives between two loads, so each post appears once. */
function uniquePosts(pages: FeedPage[]): FeedPost[] {
  const seen = new Set<string>()
  const list: FeedPost[] = []
  for (const page of pages) {
    for (const post of page.posts) {
      if (seen.has(post.id)) continue
      seen.add(post.id)
      list.push(post)
    }
  }
  return list
}

function EmptyFeed({ className }: { className?: string }) {
  return (
    <Card variant="soft" className={className}>
      <EmptyState as="h2" icon={Inbox} title={TITLE} description={PLACEHOLDER_TEXT} />
    </Card>
  )
}

/** Three still placeholder cards of the real size, so the page does not jump when the posts arrive. */
function LoadingFeed({ className }: { className?: string }) {
  return (
    <section aria-labelledby="feed-heading" className={className}>
      <h2 id="feed-heading">{TITLE}</h2>
      <div role="status" className="grid gap-5 sm:grid-cols-2 sm:gap-6">
        <span className="sr-only">Loading the feed…</span>
        {[0, 1].map((key) => (
          <div key={key} aria-hidden="true" className="h-[468px] surface-soft sm:h-[480px]" />
        ))}
      </div>
    </section>
  )
}
