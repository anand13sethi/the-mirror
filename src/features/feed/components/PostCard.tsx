import { useState } from 'react'
import { Avatar } from '@/components/ui/avatar'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { RatingPanel } from '@/features/ratings'
import { formatPostTime } from '../format'
import { postCategoryLabel } from '../labels'
import type { FeedPost, ReactionEmoji } from '../types'
import { CommentSection } from './CommentSection'
import { ReactionBar } from './ReactionBar'

type PostCardProps = {
  post: FeedPost
  /** The signed-in person, to decide whose post this is. Null when nobody is signed in. */
  userId: string | null
  canInteract: boolean
  busy: boolean
  onReact: (emoji: ReactionEmoji, on: boolean) => void
  onDelete: () => void
  onPhotoError: () => void
  /** False while the feed is still reading the ratings of its Showing Off posts in one request. */
  ratingsReady?: boolean
}

/** One post in the feed: who, when, what, the photo, reactions, comments and (for its author) delete. */
export function PostCard({
  post,
  userId,
  canInteract,
  busy,
  onReact,
  onDelete,
  onPhotoError,
  ratingsReady = true,
}: PostCardProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [commentsOpen, setCommentsOpen] = useState(false)
  const authorName = post.authorName ?? 'Former member'
  // Check-in posts stay: the record of a check-in cannot be undone by its author.
  const canDelete = post.kind !== 'checkin' && post.authorId === userId

  return (
    <li
      id={`post-${post.id}`}
      className="grid scroll-mt-4 gap-3 rounded-[15px] border border-border p-[14px] sm:rounded-xl"
    >
      <div className="flex items-center gap-3">
        <Avatar name={authorName} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14px] font-bold">{authorName}</p>
          <p className="subtitle text-[12px]">
            <time dateTime={post.createdAt}>{formatPostTime(post.createdAt)}</time>
          </p>
        </div>
        <Badge variant={post.kind === 'showing_off' ? 'tag' : 'neutral'} className="shrink-0">
          {postCategoryLabel(post)}
        </Badge>
      </div>

      {post.body && <p className="text-[14px] whitespace-pre-line">{post.body}</p>}

      {post.photoUrl && (
        <img
          src={post.photoUrl}
          alt={`Photo from ${authorName}`}
          loading="lazy"
          onError={onPhotoError}
          className="max-h-[480px] w-full rounded-lg object-cover"
        />
      )}
      {post.photoPath && !post.photoUrl && (
        <p className="subtitle text-[12px]">Photo unavailable</p>
      )}

      <ReactionBar
        reactions={post.reactions}
        canReact={canInteract}
        busy={busy}
        onToggle={onReact}
      />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Button
          type="button"
          size="sm"
          variant="ghost"
          aria-expanded={commentsOpen}
          onClick={() => setCommentsOpen((open) => !open)}
        >
          {commentsOpen ? 'Hide comments' : `Comments (${post.commentCount})`}
        </Button>

        {canDelete &&
          (confirmingDelete ? (
            <span className="flex basis-full flex-wrap items-center justify-end gap-2">
              <span className="text-[12px] font-semibold">Delete this post?</span>
              <Button
                type="button"
                size="sm"
                variant="destructive"
                disabled={busy}
                aria-label="Confirm delete"
                onClick={() => {
                  setConfirmingDelete(false)
                  onDelete()
                }}
              >
                Delete
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => setConfirmingDelete(false)}
              >
                Cancel
              </Button>
            </span>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              aria-label="Delete post"
              onClick={() => setConfirmingDelete(true)}
            >
              Delete
            </Button>
          ))}
      </div>

      {post.kind === 'showing_off' && (
        <RatingPanel
          postId={post.id}
          authorId={post.authorId}
          userId={userId}
          canRate={canInteract}
          summaryReady={ratingsReady}
        />
      )}

      {commentsOpen && <CommentSection postId={post.id} canComment={canInteract} />}
    </li>
  )
}
