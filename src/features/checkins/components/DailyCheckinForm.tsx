import { zodResolver } from '@hookform/resolvers/zod'
import { Check, WifiOff } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { useOnline } from '@/lib/use-online'
import { reviewSummary } from '../card-text'
import { isCheckinOpen, istDay } from '../ist'
import {
  dailyCheckinSchema,
  isLongSleep,
  LONG_SLEEP_HOURS,
  stepsSuggestion,
  toNumberOrNull,
  toStepsK,
  toWorkout,
  type DailyCheckinValues,
} from '../schemas'
import { useSaveDailyCheckin } from '../hooks/use-checkins'
import type { DailyCheckin } from '../types'

type DailyCheckinFormProps = {
  /** True when a workout post today already says the workout happened. */
  prefillWorkout: boolean
  onCancel?: () => void
  /** Called with the saved row, once the database has accepted it. */
  onSaved?: (saved: DailyCheckin) => void
}

type Reviewed = Pick<DailyCheckin, 'sleepHours' | 'workout' | 'stepsK'>

const CLOSED_MESSAGE = "Today's check-in closed at 11:55 PM."

/**
 * Today's check-in: sleep, workout and steps. Every field may be left blank; a blank is stored as
 * null and counts as a miss. A save cannot be undone, so the form ends with a short review of what
 * will be saved, with Save and Back. Once saved, the card replaces this form with the saved
 * values, so it cannot be submitted again from the screen. Saving waits for a connection, and the
 * day is the IST day at the moment of saving, so a form left open overnight cannot save yesterday.
 */
export function DailyCheckinForm({ prefillWorkout, onCancel, onSaved }: DailyCheckinFormProps) {
  const { user } = useAuth()
  const online = useOnline()
  const save = useSaveDailyCheckin()
  const inFlight = useRef(false)
  const [reviewed, setReviewed] = useState<Reviewed | null>(null)
  const [saving, setSaving] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    setValue,
    setFocus,
    control,
    formState: { errors },
  } = useForm<DailyCheckinValues>({
    resolver: zodResolver(dailyCheckinSchema),
    mode: 'onTouched',
    defaultValues: { sleepHours: '', workout: prefillWorkout ? 'yes' : '', stepsK: '' },
  })
  const steps = stepsSuggestion(useWatch({ control, name: 'stepsK' }))
  const longSleep = isLongSleep(useWatch({ control, name: 'sleepHours' }))

  function review(values: DailyCheckinValues) {
    setReviewed({
      sleepHours: toNumberOrNull(values.sleepHours),
      workout: toWorkout(values.workout),
      stepsK: toStepsK(values.stepsK),
    })
  }

  function back() {
    setReviewed(null)
    setTimeout(() => setFocus('sleepHours'), 0)
  }

  async function confirm(values: Reviewed) {
    if (inFlight.current || user === null) return // a second press before the first one finished
    // The day is worked out again here: an app left open past midnight saves for the new day, and
    // one left open past 23:55 is told, here, that today has closed.
    if (!isCheckinOpen()) {
      setReviewed(null)
      setError('root', { message: CLOSED_MESSAGE })
      return
    }
    inFlight.current = true
    setSaving(true)
    try {
      const saved = await save.mutateAsync({ userId: user.id, day: istDay(), ...values })
      onSaved?.(saved)
    } catch (error) {
      setReviewed(null)
      setError('root', { message: toAppError(error).message })
    } finally {
      inFlight.current = false
      setSaving(false)
    }
  }

  if (reviewed) {
    return (
      <div
        ref={(node) => node?.focus()}
        tabIndex={-1}
        role="group"
        aria-label="Review your check-in"
        className="grid gap-4 outline-none"
      >
        <p className="text-[15px]/[1.5]">{reviewSummary(reviewed)}</p>
        {reviewed.sleepHours !== null && reviewed.sleepHours > LONG_SLEEP_HOURS && (
          <p className="text-[13px] text-muted-foreground">
            {`${reviewed.sleepHours} hours of sleep is a lot. Go back if that is a typo.`}
          </p>
        )}
        <p className="text-[13px] text-muted-foreground">
          Saving posts it to the feed. It cannot be edited afterwards.
        </p>
        {!online && (
          <p role="status" className="flex items-center gap-2 text-[13px] font-medium">
            <WifiOff aria-hidden="true" className="size-4" />
            You are offline. Saving waits for a connection.
          </p>
        )}
        <div className="flex flex-wrap gap-2">
          <SubmitButton
            type="button"
            pending={saving}
            pendingLabel="Saving…"
            disabled={!online}
            onClick={() => void confirm(reviewed)}
          >
            Save
          </SubmitButton>
          <Button type="button" variant="secondary" onClick={back} disabled={saving}>
            Back
          </Button>
        </div>
      </div>
    )
  }

  return (
    <form noValidate onSubmit={(event) => void handleSubmit(review)(event)} className="grid gap-4">
      <FormField
        label="Sleep last night (hours)"
        type="number"
        inputMode="decimal"
        step="any"
        hint={
          longSleep
            ? `That is over ${LONG_SLEEP_HOURS} hours. Is it right?`
            : 'The sleep that ended this morning. Blank counts as a miss.'
        }
        error={errors.sleepHours?.message}
        {...register('sleepHours')}
      />

      <fieldset className="grid gap-2">
        <legend className="mb-1 text-[13px] font-medium">Did you work out today?</legend>
        <div className="flex gap-2">
          {(['yes', 'no'] as const).map((value) => (
            <label
              key={value}
              className="inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-pill bg-soft px-5 py-2 text-[14px] font-medium transition-colors has-[:checked]:bg-ink has-[:checked]:text-primary-foreground has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-ring has-[:focus-visible]:outline-solid"
            >
              <input type="radio" value={value} className="peer sr-only" {...register('workout')} />
              {/* A tick as well as the colour: the choice never rests on colour alone. */}
              <Check aria-hidden="true" className="hidden size-4 peer-checked:block" />
              {value === 'yes' ? 'Yes' : 'No'}
            </label>
          ))}
        </div>
        {prefillWorkout && (
          <p className="text-[12px] text-muted-foreground">
            Filled in from your workout post today. Change it if that is wrong.
          </p>
        )}
      </fieldset>

      <div className="grid gap-1">
        <FormField
          label="Steps (thousands)"
          type="number"
          inputMode="decimal"
          step="any"
          hint="Enter 0 if you took none. Blank counts as a miss."
          error={errors.stepsK?.message}
          {...register('stepsK')}
        />
        <div aria-live="polite">
          {steps && (
            <p className="flex flex-wrap items-center gap-x-2 text-[13px]">
              <span>{steps.text}</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setValue('stepsK', String(steps.stepsK), { shouldValidate: true })}
              >
                {`Use ${steps.stepsK}K`}
              </Button>
            </p>
          )}
        </div>
      </div>

      <Notice>
        One check-in per day, until 11:55 PM IST. It cannot be edited once saved, and saving posts
        it to the feed. Body metrics are never part of it.
      </Notice>

      {errors.root?.message && <FormAlert message={errors.root.message} />}

      <div className="flex flex-wrap gap-2">
        <Button type="submit">Review check-in</Button>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
