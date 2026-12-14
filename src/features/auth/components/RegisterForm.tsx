import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { toAppError } from '@/lib/errors'
import { authPath } from '@/lib/safe-next'
import { useAuth } from '../hooks/use-auth'
import {
  passwordHint,
  registerSchema,
  type RegisterOutput,
  type RegisterValues,
} from './form-schemas'

/**
 * The registration card. Creating an account is not joining a group: membership is a separate
 * step. When the address needs confirming (or already has an account; the outcome is identical on
 * purpose) the form is replaced by a "check your email" message.
 */
export function RegisterForm() {
  const { signUp } = useAuth()
  const [params] = useSearchParams()
  const [confirmationSent, setConfirmationSent] = useState(false)
  const inFlight = useRef(false)
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<RegisterValues, unknown, RegisterOutput>({
    resolver: zodResolver(registerSchema),
    mode: 'onTouched',
    defaultValues: { displayName: '', email: '', password: '', confirmPassword: '' },
  })
  const password = useWatch({ control, name: 'password' })

  async function onSubmit({ displayName, email, password }: RegisterOutput) {
    if (inFlight.current) return
    inFlight.current = true
    try {
      const result = await signUp({ displayName, email, password })
      // `signed_in` (confirmation switched off) needs nothing here: PublicOnly redirects.
      if (result.status === 'confirmation_required') setConfirmationSent(true)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    } finally {
      inFlight.current = false
    }
  }

  const signInLink = (
    <Button asChild variant="secondary" size="sm">
      <Link to={authPath('/login', params.get('next'))}>Already invited? Sign in</Link>
    </Button>
  )

  if (confirmationSent) {
    return (
      <Card className="w-full p-6 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
        >
          <MailCheck className="size-5" />
        </span>
        <h1>Check your email</h1>
        <p className="subtitle">
          If that address can receive mail, a confirmation link is on its way. Open it on this
          device to be signed in automatically.
        </p>
        <div className="mt-5">{signInLink}</div>
      </Card>
    )
  }

  return (
    <Card className="w-full p-6 sm:p-8">
      <h1 className="text-center">Register</h1>
      <p className="subtitle text-center">
        Make an account. Joining a group is a separate, more judgmental step.
      </p>

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="mt-5 grid gap-4"
      >
        <FormField
          label="Display name"
          autoComplete="name"
          autoCapitalize="words"
          error={errors.displayName?.message}
          {...register('displayName')}
        />
        <FormField
          label="Email"
          type="email"
          inputMode="email"
          autoComplete="email"
          autoCapitalize="none"
          spellCheck={false}
          error={errors.email?.message}
          {...register('email')}
        />
        <FormField
          label="Password"
          type="password"
          autoComplete="new-password"
          hint={passwordHint(password, Boolean(errors.password))}
          error={errors.password?.message}
          {...register('password')}
        />
        <FormField
          label="Confirm password"
          type="password"
          autoComplete="new-password"
          error={errors.confirmPassword?.message}
          {...register('confirmPassword')}
        />
        {errors.root?.message && <FormAlert message={errors.root.message} />}
        <SubmitButton pending={isSubmitting} pendingLabel="Creating account…">
          Create account
        </SubmitButton>
      </form>

      <div className="mt-5 text-center">{signInLink}</div>
    </Card>
  )
}
