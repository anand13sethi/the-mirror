import {
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type KeyboardEvent,
} from 'react'
import { FormAlert } from '@/components/common/FormAlert'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { useAuth } from '@/features/auth'
import { useMembers } from '@/features/membership'
import { toAppError } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { useAddComment } from '../hooks/use-feed'
import {
  activeMention,
  insertMention,
  matchingMembers,
  mentionedIds,
  type Mentionable,
} from '../mentions'
import { commentSchema } from './comment-schema'

/** About six lines. Past this the box scrolls instead of pushing the sheet around. */
const MAX_BOX_HEIGHT_PX = 168

type CommentBoxProps = {
  postId: string
  /** False while the device is offline: the comment could not be sent, so the button waits. */
  online: boolean
}

/**
 * The box under the comments. It grows with the text, and typing @ opens a list of the members to
 * name (display names only). Naming someone adds their id to the comment so the database can tell
 * them. A mention is just text: nothing is lost if the name is later edited out, the id is dropped.
 */
export function CommentBox({ postId, online }: CommentBoxProps) {
  const { user } = useAuth()
  const add = useAddComment()
  const members = useMembers(true)
  const id = useId()
  const listId = `${id}-members`
  const box = useRef<HTMLTextAreaElement | null>(null)
  const nextCursor = useRef<number | null>(null)
  const [body, setBody] = useState('')
  const [cursor, setCursor] = useState(0)
  const [picked, setPicked] = useState<Mentionable[]>([])
  const [highlighted, setHighlighted] = useState(0)
  const [dismissedAt, setDismissedAt] = useState<number | null>(null)
  const [problem, setProblem] = useState<string | null>(null)
  const [failure, setFailure] = useState<string | null>(null)

  const mention = activeMention(body, cursor)
  const choices = mention
    ? matchingMembers(
        (members.data ?? []).filter((member) => member.id !== user?.id),
        mention.query,
      )
    : []
  const pickerOpen = mention !== null && mention.start !== dismissedAt && choices.length > 0
  const active = Math.min(highlighted, Math.max(choices.length - 1, 0))

  // Grows with the text, up to a limit. Reset first so it also shrinks when text is deleted.
  useLayoutEffect(() => {
    const element = box.current
    if (!element) return
    element.style.height = 'auto'
    element.style.height = `${Math.min(element.scrollHeight, MAX_BOX_HEIGHT_PX)}px`
  }, [body])

  // After a name is inserted, the cursor goes after it once the new text is in the box.
  useEffect(() => {
    if (nextCursor.current === null || !box.current) return
    box.current.setSelectionRange(nextCursor.current, nextCursor.current)
    nextCursor.current = null
  }, [body])

  function onChange(event: ChangeEvent<HTMLTextAreaElement>) {
    setBody(event.target.value)
    setCursor(event.target.selectionStart)
    setHighlighted(0)
    setProblem(null)
  }

  function choose(member: Mentionable) {
    if (!mention) return
    const next = insertMention(body, mention, cursor, member.displayName)
    nextCursor.current = next.cursor
    setBody(next.text)
    setCursor(next.cursor)
    setPicked((previous) =>
      previous.some((p) => p.id === member.id) ? previous : [...previous, member],
    )
    box.current?.focus()
  }

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (!pickerOpen) return
    const choice = choices[active]
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setHighlighted((active + 1) % choices.length)
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setHighlighted((active - 1 + choices.length) % choices.length)
    } else if ((event.key === 'Enter' || event.key === 'Tab') && choice) {
      event.preventDefault()
      choose(choice)
    } else if (event.key === 'Escape' && mention) {
      // Closes the list only: the sheet around it is told to stand down (see PostSheet).
      event.preventDefault()
      setDismissedAt(mention.start)
    }
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    setFailure(null)
    const checked = commentSchema.safeParse({ body })
    if (!checked.success) {
      setProblem(checked.error.issues[0]?.message ?? 'Write a comment first.')
      return
    }
    try {
      await add.mutateAsync({
        postId,
        body: checked.data.body,
        mentionIds: mentionedIds(checked.data.body, picked),
      })
      setBody('')
      setCursor(0)
      setPicked([])
    } catch (error) {
      setFailure(toAppError(error).message)
    }
  }

  return (
    <form noValidate onSubmit={(event) => void onSubmit(event)} className="grid gap-2">
      <Label htmlFor={id}>Add a comment</Label>
      <div className="relative flex items-end gap-2">
        <div className="relative min-w-0 flex-1">
          <Textarea
            ref={box}
            id={id}
            rows={1}
            value={body}
            autoComplete="off"
            onChange={onChange}
            onKeyDown={onKeyDown}
            onSelect={(event) => setCursor(event.currentTarget.selectionStart)}
            onBlur={() => setDismissedAt(null)}
            role="combobox"
            aria-expanded={pickerOpen}
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={pickerOpen ? `${listId}-${active}` : undefined}
            aria-invalid={problem ? true : undefined}
            aria-describedby={`${id}-note`}
            className="min-h-11 resize-none overflow-y-auto"
          />
          {pickerOpen && (
            <ul
              id={listId}
              role="listbox"
              aria-label="Members to mention"
              className="absolute right-0 bottom-full left-0 z-10 mb-1 max-h-52 overflow-y-auto rounded-xl border border-border bg-popover p-1 shadow-modal"
            >
              {choices.map((member, index) => (
                <li
                  key={member.id}
                  id={`${listId}-${index}`}
                  role="option"
                  aria-selected={index === active}
                  // Pressing must not blur the box, or the list closes before the choice lands.
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => choose(member)}
                  className={cn(
                    'flex min-h-11 cursor-pointer items-center rounded-lg px-3 text-[15px]',
                    index === active && 'bg-soft',
                  )}
                >
                  {member.displayName}
                </li>
              ))}
            </ul>
          )}
        </div>
        <SubmitButton
          pending={add.isPending}
          pendingLabel="Sending…"
          disabled={!online}
          className="shrink-0"
        >
          Comment
        </SubmitButton>
      </div>
      <p id={`${id}-note`} className="text-[12px]/[1.5] text-muted-foreground">
        {problem ? (
          <span className="text-[13px] font-medium text-destructive">{problem}</span>
        ) : (
          'Type @ to mention a member.'
        )}
      </p>
      {!online && (
        <p role="status" className="text-[13px] text-muted-foreground">
          You're offline, so commenting is paused until you're back.
        </p>
      )}
      {failure && <FormAlert message={failure} />}
    </form>
  )
}
