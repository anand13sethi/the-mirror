import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent } from '@/components/ui/sheet'
import { RatingPanel } from '@/features/ratings'
import { formatDateTime } from '@/lib/date-format'
import { isEditable, postAuthorLabel, postCategoryLabel } from '../labels'
import { reactionWho } from '../reaction-names'
import type { FeedPost, ReactionEmoji } from '../types'
import { CommentSection } from './CommentSection'
import { PollPanel } from './PollPanel'
import { PostEditor } from './PostEditor'
import { ReactionPopover, ReactionWhoList } from './ReactionPopover'
import { RecapAwards } from './RecapAwards'

type PostSheetProps = {
  post: FeedPost
  open: boolean
  onOpenChange: (open: boolean) => void
  userId: string | null
  /** Members react, comment, rate and vote. The Ghost only reads. */
  canInteract: boolean
  /** The Ghost can delete any post. */
  isAdmin: boolean
  /** False while the device is offline: reactions, comments, votes and edits could not be sent. */
  online: boolean
  onReact: (postId: string, emoji: ReactionEmoji, on: boolean) => void
  onDelete: (postId: string) => void
  /** Opens the photo fullscreen. Given only for a post with a photo. */
  onViewPhoto?: () => void
  /** The photo's link stopped working: the owner of the list signs it again. */
  onPhotoError?: () => void
}

/**
 * The detail of one post, opened from its card or from /post/:id: the whole text, who reacted, a
 * poll's votes, the peer ratings of a Showing Off post (kept out of the card on purpose), the
 * comments, and the author's edit (for 10 minutes) and delete. The Ghost can delete any post.
 */
export function PostSheet({
  post,
  open,
  onOpenChange,
  userId,
  canInteract,
  isAdmin,
  online,
  onReact,
  onDelete,
  onViewPhoto,
  onPhotoError,
}: PostSheetProps) {
  const [confirmingDelete, setConfirmingDelete] = useState(false)
  const [editing, setEditing] = useState(false)
  const authorName = postAuthorLabel(post)
  const isOwn = post.authorId !== null && post.authorId === userId
  // Check-in posts stay: the record of a check-in cannot be undone by its author.
  const canDelete = isAdmin || (isOwn && canInteract && post.kind !== 'checkin')
  const canEdit = isOwn && canInteract && isEditable(post)
  const when = `${formatDateTime(post.createdAt)}${post.editedAt ? ' · edited' : ''}`

  return (
    <Sheet
      open={open}
      onOpenChange={(next) => {
        if (!next) {
          setConfirmingDelete(false)
          setEditing(false)
        }
        onOpenChange(next)
      }}
    >
      <SheetContent
        width="lg"
        title={`${authorName}, ${postCategoryLabel(post)}`}
        description={when}
        onEscapeKeyDown={(event) => {
          // The sheet hears Escape before the box does. An open @mention list takes it first.
          const target = event.target
          if (target instanceof HTMLElement && target.getAttribute('aria-expanded') === 'true') {
            event.preventDefault()
          }
        }}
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
                onError={onPhotoError}
                className="absolute inset-0 size-full object-cover object-[50%_28%]"
              />
            </button>
          )}
          {editing ? (
            <PostEditor post={post} online={online} onDone={() => setEditing(false)} />
          ) : (
            post.body && (
              <p className="font-display text-[21px]/[1.3] tracking-[-0.01em] whitespace-pre-line">
                {post.body}
              </p>
            )
          )}
          {canEdit && !editing && (
            <div className="-mt-3">
              <Button type="button" size="sm" variant="ghost" onClick={() => setEditing(true)}>
                Edit text
              </Button>
            </div>
          )}

          {post.recap && <RecapAwards recap={post.recap} />}
          {post.poll && (
            <PollPanel post={post} userId={userId} canVote={canInteract} online={online} />
          )}

          <div>
            <div className="-mx-2 flex items-center gap-1">
              <ReactionPopover
                reactions={post.reactions}
                canReact={canInteract}
                online={online}
                onToggle={(emoji, on) => onReact(post.id, emoji, on)}
              />
            </div>
            <ReactionWhoList
              who={reactionWho(post.reactions)}
              className="mt-1 border-t-0 px-0 pt-0"
            />
          </div>

          {post.kind === 'showing_off' && post.authorId && (
            <RatingPanel
              postId={post.id}
              authorId={post.authorId}
              userId={userId}
              canRate={canInteract}
            />
          )}

          <CommentSection
            postId={post.id}
            canComment={canInteract}
            userId={userId}
            isAdmin={isAdmin}
            online={online}
          />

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
                  aria-label="Confirm delete"
                  onClick={() => {
                    setConfirmingDelete(false)
                    onOpenChange(false)
                    onDelete(post.id)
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
