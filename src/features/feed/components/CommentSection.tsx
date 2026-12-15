import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { ErrorState } from '@/components/common/ErrorState'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { LoadingState } from '@/components/common/LoadingState'
import { SubmitButton } from '@/components/common/SubmitButton'
import { toAppError } from '@/lib/errors'
import { useAddComment, useComments } from '../hooks/use-feed'
import { formatPostTime } from '../format'
import { commentSchema, type CommentOutput, type CommentValues } from './comment-schema'

type CommentSectionProps = {
  postId: string
  /** Only members comment. Everyone else reads the comments. */
  canComment: boolean
}

/** The comments on one post, oldest first, with a box to add one. Shown only when opened. */
export function CommentSection({ postId, canComment }: CommentSectionProps) {
  const comments = useComments(postId, true)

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
          {comments.data.map((comment) => (
            <li key={comment.id} className="grid gap-0.5">
              <p className="text-[13px]">
                <span className="font-semibold">{comment.authorName ?? 'Former member'}</span>{' '}
                <time className="subtitle text-[11px]" dateTime={comment.createdAt}>
                  {formatPostTime(comment.createdAt)}
                </time>
              </p>
              <p className="text-[14px] whitespace-pre-line">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
      {canComment && <CommentForm postId={postId} />}
    </section>
  )
}

function CommentForm({ postId }: { postId: string }) {
  const add = useAddComment()
  const {
    register,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<CommentValues, unknown, CommentOutput>({
    resolver: zodResolver(commentSchema),
    mode: 'onTouched',
    defaultValues: { body: '' },
  })

  async function onSubmit({ body }: CommentOutput) {
    try {
      await add.mutateAsync({ postId, body })
      reset({ body: '' })
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="grid gap-2"
    >
      <div className="flex items-end gap-2">
        <FormField
          label="Add a comment"
          autoComplete="off"
          error={errors.body?.message}
          className="min-w-0 flex-1"
          {...register('body')}
        />
        <SubmitButton pending={isSubmitting} pendingLabel="Sending…" className="shrink-0">
          Comment
        </SubmitButton>
      </div>
      {errors.root?.message && <FormAlert message={errors.root.message} />}
    </form>
  )
}
