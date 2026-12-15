import { zodResolver } from '@hookform/resolvers/zod'
import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/notice'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { dailyCheckinSchema, toNumberOrNull, toWorkout, type DailyCheckinValues } from '../schemas'
import { useSaveDailyCheckin } from '../hooks/use-checkins'

type DailyCheckinFormProps = {
  /** Today's IST day, `YYYY-MM-DD`. The database accepts only today. */
  day: string
  /** True when a workout post today already says the workout happened. */
  prefillWorkout: boolean
  onCancel?: () => void
}

/**
 * Today's check-in: sleep, workout and steps. Every field may be left blank; a blank is stored as
 * null and counts as a miss. Once saved, the card replaces this form with the saved values, so
 * the form cannot be submitted again from the screen.
 */
export function DailyCheckinForm({ day, prefillWorkout, onCancel }: DailyCheckinFormProps) {
  const { user } = useAuth()
  const save = useSaveDailyCheckin()
  const inFlight = useRef(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DailyCheckinValues>({
    resolver: zodResolver(dailyCheckinSchema),
    mode: 'onTouched',
    defaultValues: { sleepHours: '', workout: prefillWorkout ? 'yes' : '', stepsK: '' },
  })

  async function onSubmit(values: DailyCheckinValues) {
    if (inFlight.current || user === null) return // a second press before the first one finished
    inFlight.current = true
    try {
      await save.mutateAsync({
        userId: user.id,
        day,
        sleepHours: toNumberOrNull(values.sleepHours),
        workout: toWorkout(values.workout),
        stepsK: toNumberOrNull(values.stepsK),
      })
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    } finally {
      inFlight.current = false
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="grid gap-4"
    >
      <FormField
        label="Sleep last night (hours)"
        type="number"
        inputMode="decimal"
        step="any"
        hint="The sleep that ended this morning. Blank counts as a miss."
        error={errors.sleepHours?.message}
        {...register('sleepHours')}
      />

      <fieldset className="grid gap-2">
        <legend className="text-[13px] font-semibold">Did you work out today?</legend>
        <div className="flex gap-2">
          <label className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-[14px] font-semibold has-[:checked]:border-primary has-[:checked]:bg-accent">
            <input type="radio" value="yes" className="accent-primary" {...register('workout')} />
            Yes
          </label>
          <label className="inline-flex min-h-11 items-center gap-2 rounded-lg border border-border bg-card px-4 py-2 text-[14px] font-semibold has-[:checked]:border-primary has-[:checked]:bg-accent">
            <input type="radio" value="no" className="accent-primary" {...register('workout')} />
            No
          </label>
        </div>
        {prefillWorkout && (
          <p className="text-[11px] text-muted-foreground">
            Filled in from your workout post today. Change it if that is wrong.
          </p>
        )}
      </fieldset>

      <FormField
        label="Steps (thousands)"
        type="number"
        inputMode="decimal"
        step="any"
        hint="Enter 0 if you took none. Blank counts as a miss."
        error={errors.stepsK?.message}
        {...register('stepsK')}
      />

      <Notice>
        One check-in for today. It cannot be edited after you save it, and saving posts it to the
        feed.
      </Notice>

      {errors.root?.message && <FormAlert message={errors.root.message} />}

      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={isSubmitting} pendingLabel="Saving…">
          Save check-in
        </SubmitButton>
        {onCancel && (
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isSubmitting}>
            Cancel
          </Button>
        )}
      </div>
    </form>
  )
}
