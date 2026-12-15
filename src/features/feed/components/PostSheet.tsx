import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { RatingPanel } from '@/features/ratings'
import { formatPostTime } from '../format'
import { postCategoryLabel } from '../labels'
import type { FeedPost } from '../types'
import { CommentSection } from './CommentSection'

type PostSheetProps = {
  post: FeedPost
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string | null
  canInteract: boolean
  busy: boolean
  onDelete: () => void
  /** False while the feed is still reading the ratings of its Showing Off posts in one request. */
  ratingsReady?: boolean
  /** Opens the photo fullscreen. Given only for a post with a photo. */
  onViewPhoto?: () => void
}

/**
 * The detail of one post, opened from its card: the whole text, the peer ratings of a Showing Off
 * post (kept out of the card on purpose), the comments, and a member's delete of their own post.
 */
export function PostSheet({
  post,
  open,
  onOpenChange,
  userId,
  canInteract,
  busy,
  onDelete,
  ratingsReady = true,
  onViewPhoto,
}: PostSheetProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const authorName = post.authorName ?? 'Former member'
  // Check-in posts stay: the record of a check-in cannot be undone by its author.
  const canDelete = post.kind !== 'checkin' && post.authorId === userId

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) setConfirmingDelete(false)
        onOpenChange(next)
      }}
    >
      <SheetContent
        width="lg"
        title={`${authorName}, ${postCategoryLabel(post)}`}
        description={formatPostTime(post.createdAt)}
      >
        <div className="grid gap-6">
          {post.photoUrl && onViewPhoto && (
            <button
              type="button"
              onClick={onViewPhoto}
              aria-label={`View photo from ${authorName} fullscreen`}
              className="relative block h-56 w-full cursor-zoom-in overflow-hidden rounded-2xl bg-soft"
            >
              <img
                src={post.photoUrl}
                alt=""
                className="absolute inset-0 size-full object-cover object-[50%_28%]"
              />
            </button>
          )}
          {post.body && (
            <p className="font-display text-[21px]/[1.3] tracking-[-0.01em] whitespace-pre-line">
              {post.body}
            </p>
          )}

          {post.kind === 'showing_off' && (
            <RatingPanel
              postId={post.id}
              authorId={post.authorId}
              userId={userId}
              canRate={canInteract}
              summaryReady={ratingsReady}
            />
          )}

          <CommentSection postId={post.id} canComment={canInteract} />

          {canDelete &&
            (confirmingDelete ? (
              <div className="flex flex-wrap items-center gap-2 rounded-xl bg-destructive-soft p-3">
                <span className="mr-auto text-[14px] font-medium text-destructive">
                  Delete this post?
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="destructive"
                  disabled={busy}
                  aria-label="Confirm delete"
                  onClick={() => {
                    setConfirmingDelete(false)
                    onOpenChange(false)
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
              </div>
            ) : (
              <div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy}
                  aria-label="Delete post"
                  onClick={() => setConfirmingDelete(true)}
                >
                  Delete post
                </Button>
              </div>
            ))}
        </div>
      </SheetContent>
    </Sheet>
  )
}
