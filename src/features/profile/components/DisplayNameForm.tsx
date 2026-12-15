import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { toast } from 'sonner'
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
  /** Called after the name is saved, e.g. to close the sheet the form sits in. */
  onSaved?: () => void
}

/** The name other members see. Validated here and again by the database. */
export function DisplayNameForm({ initialName, onSaved }: DisplayNameFormProps) {
  const update = useUpdateDisplayName()
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<DisplayNameValues, unknown, DisplayNameOutput>({
    resolver: zodResolver(displayNameSchema),
    mode: 'onTouched',
    defaultValues: { displayName: initialName },
  })

  async function onSubmit({ displayName }: DisplayNameOutput) {
    try {
      await update.mutateAsync(displayName)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
      return
    }
    toast('Saved. One less thing to negotiate with yourself.')
    onSaved?.()
  }

  return (
    <form
      noValidate
      onSubmit={(event) => void handleSubmit(onSubmit)(event)}
      className="grid gap-5"
    >
      <FormField
        label="Display name"
        autoComplete="nickname"
        hint={`The name the circle sees. 1 to ${DISPLAY_NAME_MAX} characters.`}
        error={errors.displayName?.message}
        {...register('displayName')}
      />
      {errors.root?.message && <FormAlert message={errors.root.message} />}
      <SubmitButton
        pending={isSubmitting}
        pendingLabel="Saving…"
        className="w-full sm:w-auto sm:justify-self-start"
      >
        Save name
      </SubmitButton>
    </form>
  )
}
