import { Plus, Users, X } from 'lucide-react'
import { useId, useRef, useState, type FormEvent } from 'react'
import { Link } from 'react-router'
import { toast } from 'sonner'
import { FormAlert } from '@/components/common/FormAlert'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { toAppError } from '@/lib/errors'
import { useOnline } from '@/lib/use-online'
import { useCreatePoll } from '../hooks/use-composer'
import {
  checkPoll,
  POLL_MAX_OPTIONS,
  POLL_MIN_OPTIONS,
  POLL_OPTION_MAX_LENGTH,
  POLL_QUESTION_MAX_LENGTH,
  type PollProblems,
} from '../poll-schema'

const DONE = 'Your poll is now in the circle.'

/**
 * A question and two to four options, for the group to vote on. Each member has one vote they can
 * change, and votes are shown by name. Nobody has to vote. The database decides who may post; the
 * form checks what it can see before it asks.
 */
export function PollComposer() {
  const ids = useId()
  const online = useOnline()
  const createPoll = useCreatePoll()
  const inFlight = useRef(false)
  const [question, setQuestion] = useState('')
  const [options, setOptions] = useState(['', ''])
  const [problems, setProblems] = useState<PollProblems | null>(null)
  const [failure, setFailure] = useState<string | null>(null)
  const [posted, setPosted] = useState(false)

  const questionId = `${ids}-question`
  const optionsId = `${ids}-options`

  function setOption(index: number, value: string) {
    setOptions((previous) => previous.map((option, at) => (at === index ? value : option)))
  }

  async function onSubmit(event: FormEvent) {
    event.preventDefault()
    if (inFlight.current) return
    setFailure(null)
    setPosted(false)
    const checked = checkPoll(question, options)
    setProblems(checked.problems)
    if (!checked.poll) return
    inFlight.current = true
    try {
      await createPoll.mutateAsync(checked.poll)
      setQuestion('')
      setOptions(['', ''])
      setPosted(true)
      toast(DONE)
    } catch (error) {
      setFailure(toAppError(error).message)
    } finally {
      inFlight.current = false
    }
  }

  return (
    <Card>
      <form
        noValidate
        aria-labelledby={`${ids}-heading`}
        onSubmit={(event) => void onSubmit(event)}
        className="grid gap-6"
      >
        <h2 id={`${ids}-heading`} className="sr-only">
          Ask the circle a question
        </h2>

        <div className="grid gap-2">
          <Label htmlFor={questionId}>Question</Label>
          <Textarea
            id={questionId}
            rows={2}
            value={question}
            placeholder="Which day should the long walk be?"
            onChange={(event) => setQuestion(event.target.value)}
            aria-invalid={problems?.question ? true : undefined}
            aria-describedby={problems?.question ? `${questionId}-error` : `${questionId}-hint`}
          />
          {problems?.question ? (
            <p id={`${questionId}-error`} className="text-[13px] font-medium text-destructive">
              {problems.question}
            </p>
          ) : (
            <p id={`${questionId}-hint`} className="text-[12px]/[1.5] text-muted-foreground">
              Up to {POLL_QUESTION_MAX_LENGTH} characters.
            </p>
          )}
        </div>

        <fieldset className="grid gap-3" aria-describedby={`${optionsId}-note`}>
          <legend className="mb-2 text-[13px] font-medium">Options</legend>
          {options.map((option, index) => {
            const error = problems?.optionLengths[index]
            return (
              <div key={index} className="flex items-start gap-2">
                <div className="grid min-w-0 flex-1 gap-1.5">
                  <Label htmlFor={`${optionsId}-${index}`} className="sr-only">
                    Option {index + 1}
                  </Label>
                  <Input
                    id={`${optionsId}-${index}`}
                    value={option}
                    placeholder={`Option ${index + 1}`}
                    autoComplete="off"
                    onChange={(event) => setOption(index, event.target.value)}
                    aria-invalid={error ? true : undefined}
                    aria-describedby={error ? `${optionsId}-${index}-error` : undefined}
                  />
                  {error && (
                    <p
                      id={`${optionsId}-${index}-error`}
                      className="text-[13px] font-medium text-destructive"
                    >
                      {error}
                    </p>
                  )}
                </div>
                {options.length > POLL_MIN_OPTIONS && (
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove option ${index + 1}`}
                    onClick={() =>
                      setOptions((previous) => previous.filter((_, at) => at !== index))
                    }
                  >
                    <X aria-hidden="true" />
                  </Button>
                )}
              </div>
            )
          })}
          {options.length < POLL_MAX_OPTIONS && (
            <div>
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => setOptions((previous) => [...previous, ''])}
              >
                <Plus aria-hidden="true" />
                Add an option
              </Button>
            </div>
          )}
          <p id={`${optionsId}-note`} className="text-[12px]/[1.5] text-muted-foreground">
            {POLL_MIN_OPTIONS} to {POLL_MAX_OPTIONS} options, up to {POLL_OPTION_MAX_LENGTH}{' '}
            characters each.
          </p>
          {problems?.options && (
            <p className="text-[13px] font-medium text-destructive">{problems.options}</p>
          )}
        </fieldset>

        <p className="flex items-center gap-2 text-[13px] text-muted-foreground">
          <Users aria-hidden="true" className="size-4 shrink-0" />
          <span>
            <span className="font-medium text-foreground">Audience</span>
            <span aria-hidden="true"> · </span> Visible to the circle. Votes show names.
          </span>
        </p>

        {failure && <FormAlert message={failure} />}

        <div className="grid gap-3">
          <SubmitButton
            pending={createPoll.isPending}
            pendingLabel="Sharing…"
            disabled={!online}
            className="w-full sm:w-auto sm:justify-self-start"
          >
            Share poll
          </SubmitButton>
          {!online && (
            <p role="status" className="text-[13px] text-muted-foreground">
              You're offline, so posting is paused until you're back.
            </p>
          )}
          <div role="status" className="text-[14px] text-muted-foreground">
            {posted && (
              <>
                <span>{DONE} </span>
                <Link
                  to="/home"
                  className="inline-flex min-h-11 items-center font-semibold text-accent-foreground underline underline-offset-4"
                >
                  See it in the feed
                </Link>
              </>
            )}
          </div>
        </div>
      </form>
    </Card>
  )
}
