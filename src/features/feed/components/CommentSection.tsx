import { Trash2 } from 'lucide-react'
import { useState } from 'react'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { LoadingState } from '@/components/common/LoadingState'
import { Button } from '@/components/ui/button'
import { formatDateTime } from '@/lib/date-format'
import { toAppError } from '@/lib/errors'
import { useComments, useDeleteComment } from '../hooks/use-feed'
import type { FeedComment } from '../types'
import { CommentBox } from './CommentBox'

type CommentSectionProps = {
  postId: string
  /** Only members comment. Everyone else reads the comments. */
  canComment: boolean
  /** The signed-in person, to decide whose comments they can delete. */
  userId: string | null
  /** The Ghost can delete any comment. */
  isAdmin: boolean
  /** False while the device is offline: a comment could not be sent. */
  online: boolean
}

/**
 * The comments on one post, oldest first, with a box to add one. Shown only when opened. A member
 * can delete their own comment, and the Ghost any comment; the database decides both.
 */
export function CommentSection({
  postId,
  canComment,
  userId,
  isAdmin,
  online,
}: CommentSectionProps) {
  const comments = useComments(postId, true)
  const remove = useDeleteComment()
  const [confirming, setConfirming] = useState<string | null>(null)

  function canDelete(comment: FeedComment): boolean {
    return isAdmin || (canComment && comment.authorId === userId)
  }

  return (
    <section aria-label="Comments" className="grid gap-3 border-t border-border pt-3">
      {comments.isPending && <LoadingState label="Loading comments…" lines={1} />}
      {comments.isError && !comments.data && (
        <ErrorState
          as="h3"
          title="Comments"
          message={toAppError(comments.error).message}
          onRetry={() => void comments.refetch()}
        />
      )}
      {comments.data && comments.data.length === 0 && <p className="subtitle">No comments yet.</p>}
      {comments.data && comments.data.length > 0 && (
        <ul className="grid gap-2.5">
          {comments.data.map((comment) => {
            const authorName = comment.authorName ?? 'Former member'
            return (
              <li key={comment.id} className="grid gap-0.5">
                <p className="flex items-center gap-1 text-[13px]">
                  <span className="font-semibold">{authorName}</span>{' '}
                  <time className="subtitle text-[12px]" dateTime={comment.createdAt}>
                    {formatDateTime(comment.createdAt)}
                  </time>
                  {canDelete(comment) && confirming !== comment.id && (
                    <button
                      type="button"
                      aria-label={`Delete comment by ${authorName}`}
                      disabled={remove.isPending}
                      onClick={() => {
                        remove.reset()
                        setConfirming(comment.id)
                      }}
                      className="-my-3 ml-auto inline-flex size-11 shrink-0 items-center justify-center rounded-pill text-muted-foreground transition-colors hover:bg-soft hover:text-foreground"
                    >
                      <Trash2 aria-hidden="true" className="size-4" strokeWidth={1.75} />
                    </button>
                  )}
                </p>
                <p className="text-[14px] whitespace-pre-line">{comment.body}</p>
                {confirming === comment.id && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 rounded-xl bg-destructive-soft p-3">
                    <span className="mr-auto text-[14px] font-medium text-destructive">
                      Delete this comment?
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="destructive"
                      disabled={remove.isPending}
                      aria-label="Confirm delete comment"
                      onClick={() =>
                        remove.mutate(
                          { postId, commentId: comment.id },
                          { onSettled: () => setConfirming(null) },
                        )
                      }
                    >
                      Delete
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={() => setConfirming(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
      {remove.isError && <FormAlert message={toAppError(remove.error).message} />}
      {canComment && <CommentBox postId={postId} online={online} />}
    </section>
  )
}
