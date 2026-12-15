import { zodResolver } from '@hookform/resolvers/zod'
import { Check } from 'lucide-react'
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
import type { DailyCheckin } from '../types'

type DailyCheckinFormProps = {
  /** Today's IST day, `YYYY-MM-DD`. The database accepts only today. */
  day: string
  /** True when a workout post today already says the workout happened. */
  prefillWorkout: boolean
  onCancel?: () => void
  /** Called with the saved row, once the database has accepted it. */
  onSaved?: (saved: DailyCheckin) => void
}

/**
 * Today's check-in: sleep, workout and steps. Every field may be left blank; a blank is stored as
 * null and counts as a miss. Once saved, the card replaces this form with the saved values, so
 * the form cannot be submitted again from the screen.
 */
export function DailyCheckinForm({
  day,
  prefillWorkout,
  onCancel,
  onSaved,
}: DailyCheckinFormProps) {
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
      const saved = await save.mutateAsync({
        userId: user.id,
        day,
        sleepHours: toNumberOrNull(values.sleepHours),
        workout: toWorkout(values.workout),
        stepsK: toNumberOrNull(values.stepsK),
      })
      onSaved?.(saved)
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
        One check-in per day. It cannot be edited once saved, and saving posts it to the feed. Body
        metrics are never part of it.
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
