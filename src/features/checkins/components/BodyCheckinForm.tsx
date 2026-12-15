import { zodResolver } from '@hookform/resolvers/zod'
import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { useAuth } from '@/features/auth'
import { toAppError } from '@/lib/errors'
import { istDay, istWeekStart } from '../ist'
import { useSaveBodyCheckin } from '../hooks/use-checkins'
import { bodyCheckinSchema, toNumberOrNull, type BodyCheckinValues } from '../schemas'

/** One id, so two screens that save the same values never stack two identical toasts. */
const SAVED_TOAST_ID = 'body-checkin-saved'

type BodyCheckinFormProps = {
  /** The one baseline per person (`true`), or this week's check-in (`false`). */
  isJoin: boolean
  onCancel?: () => void
  /** Runs once the values are saved (the form itself has already shown its toast). */
  onSaved?: () => void
}

/**
 * Weight, waist and body fat. Every field may be left blank: a blank is stored as null, shows as
 * "not logged", and is never a miss. The week is always the current IST week.
 */
export function BodyCheckinForm({ isJoin, onCancel, onSaved }: BodyCheckinFormProps) {
  const { user } = useAuth()
  const save = useSaveBodyCheckin()
  const inFlight = useRef(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<BodyCheckinValues>({
    resolver: zodResolver(bodyCheckinSchema),
    mode: 'onTouched',
    defaultValues: { weightKg: '', waistCm: '', bodyFatPct: '' },
  })

  async function onSubmit(values: BodyCheckinValues) {
    if (inFlight.current || user === null) return
    inFlight.current = true
    try {
      await save.mutateAsync({
        userId: user.id,
        weekStart: istWeekStart(istDay()),
        isJoin,
        weightKg: toNumberOrNull(values.weightKg),
        waistCm: toNumberOrNull(values.waistCm),
        bodyFatPct: toNumberOrNull(values.bodyFatPct),
      })
      toast('Saved. One less thing to negotiate with yourself.', { id: SAVED_TOAST_ID })
      onSaved?.()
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
      className="grid gap-5"
    >
      {/* Three across from tablet up; one column on a phone, where 16px inputs need the room. */}
      <div className="grid gap-4 sm:grid-cols-3">
        <FormField
          label="Weight (kg)"
          type="number"
          inputMode="decimal"
          step="any"
          placeholder="Not logged"
          error={errors.weightKg?.message}
          {...register('weightKg')}
        />
        <FormField
          label="Waist (cm)"
          type="number"
          inputMode="decimal"
          step="any"
          placeholder="Not logged"
          error={errors.waistCm?.message}
          {...register('waistCm')}
        />
        <FormField
          label="Body fat (%)"
          type="number"
          inputMode="decimal"
          step="any"
          placeholder="Not logged"
          error={errors.bodyFatPct?.message}
          {...register('bodyFatPct')}
        />
      </div>

      <p className="subtitle text-[13px]">
        {isJoin
          ? 'Your baseline is saved once and cannot be edited. A blank field stays “Not logged”.'
          : 'One check-in per week, and it cannot be edited once saved. A blank field stays “Not logged”.'}
      </p>

      {errors.root?.message && <FormAlert message={errors.root.message} />}

      <div className="flex flex-wrap gap-2">
        <SubmitButton pending={isSubmitting} pendingLabel="Saving…">
          {isJoin ? 'Save baseline' : 'Save weekly check-in'}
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
