import { useId, useState, type FormEvent } from 'react'
import { FormAlert } from '@/components/common/FormAlert'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toAppError } from '@/lib/errors'
import { useEditPost } from '../hooks/use-feed'
import type { FeedPost } from '../types'

/** The most a post's text can hold; a poll question is shorter. The database checks both. */
export const POST_TEXT_MAX_LENGTH = 1000
export const POLL_QUESTION_MAX_LENGTH = 200

type PostEditorProps = {
  post: FeedPost
  /** False while the device is offline: the change could not be sent. */
  online: boolean
  onDone: () => void
}

/** What is wrong with the new text, or null. Length counts characters, not bytes. */
function textProblem(post: FeedPost, text: string): string | null {
  const limit = post.kind === 'poll' ? POLL_QUESTION_MAX_LENGTH : POST_TEXT_MAX_LENGTH
  // A post with a photo may lose its words; every other post needs some.
  if (text === '' && (post.kind === 'poll' || post.photoPath === null)) {
    return post.kind === 'poll'
      ? 'A poll needs a question.'
      : 'Add some text, or leave it as it is.'
  }
  if ([...text].length > limit) return `Use ${limit} characters or fewer.`
  return null
}

/**
 * Changes the words of the author's own post, within the 10 minutes the database allows. Only the
 * text changes: the category, photo and everything else stay as they were.
 */
export function PostEditor({ post, online, onDone }: PostEditorProps) {
  const id = useId()
  const edit = useEditPost()
  const [text, setText] = useState(post.body)
  const [problem, setProblem] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = text.trim()
    const found = textProblem(post, trimmed)
    setProblem(found)
    setFailure(null)
    if (found) return
    if (trimmed === post.body) {
      onDone()
      return
    }
    try {
      await edit.mutateAsync({ postId: post.id, body: trimmed })
      onDone()
    } catch (error) {
      setFailure(toAppError(error).message)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="grid gap-3">
      <Label htmlFor={id}>{post.kind === 'poll' ? 'Question' : 'Edit your text'}</Label>
      <Textarea
        id={id}
        rows={4}
        value={text}
        onChange={(event) => setText(event.target.value)}
        aria-invalid={problem ? true : undefined}
        aria-describedby={`${id}-note`}
      />
      <p id={`${id}-note`} className="text-[12px]/[1.5] text-muted-foreground">
        {problem ? (
          <span className="text-[13px] font-medium text-destructive">{problem}</span>
        ) : (
          'You can change the text for 10 minutes after posting. It will say “edited”.'
        )}
      </p>
      {failure && <FormAlert message={failure} />}
      {!online && (
        <p role="status" className="text-[13px] text-muted-foreground">
          You're offline, so the change can't be saved yet.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={edit.isPending} pendingLabel="Saving…" disabled={!online}>
          Save
        </SubmitButton>
        <Button type="button" variant="ghost" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
