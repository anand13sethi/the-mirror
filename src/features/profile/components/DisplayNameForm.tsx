import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { toAppError } from '@/lib/errors'
import {
  DISPLAY_NAME_MAX,
  displayNameSchema,
  type DisplayNameOutput,
  type DisplayNameValues,
} from '../display-name'
import { useUpdateDisplayName } from '../hooks/use-profile'

type DisplayNameFormProps = {
  initialName: string
}

/** The name other members see. Validated here and again by the database. */
export function DisplayNameForm({ initialName }: DisplayNameFormProps) {
  const update = useUpdateDisplayName()
  const [saved, setSaved] = useState(false)
  const {
    register,
    handleSubmit,
    setError,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<DisplayNameValues, unknown, DisplayNameOutput>({
    resolver: zodResolver(displayNameSchema),
    mode: 'onTouched',
    defaultValues: { displayName: initialName },
  })

  async function onSubmit({ displayName }: DisplayNameOutput) {
    setSaved(false)
    try {
      await update.mutateAsync(displayName)
      reset({ displayName })
      setSaved(true)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    }
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="grid gap-4"
    >
      <FormField
        label="Display name"
        autoComplete="nickname"
        hint={`The name the group sees. 1 to ${DISPLAY_NAME_MAX} characters.`}
        error={errors.displayName?.message}
        {...register('displayName')}
      />
      {errors.root?.message && <FormAlert message={errors.root.message} />}
      <div className="flex items-center gap-3">
        <SubmitButton size="sm" pending={isSubmitting} pendingLabel="Saving…">
          Save name
        </SubmitButton>
        {saved && (
          <p role="status" className="text-[12px] font-semibold text-success">
            Name saved.
          </p>
        )}
      </div>
    </form>
  )
}
