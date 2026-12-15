import { zodResolver } from '@hookform/resolvers/zod'
import { MailCheck } from 'lucide-react'
import { useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useAuth } from '../hooks/use-auth'
import {
  forgotPasswordSchema,
  type ForgotPasswordOutput,
  type ForgotPasswordValues,
} from './form-schemas'

/** Shown after every submit, whether or not an account exists and whatever the request did. */
export const RESET_REQUESTED_MESSAGE =
  'If an account exists for that email, a reset link is on its way.'

/**
 * Asks for an email and requests a reset link. The answer never differs: success, an unknown
 * address and a failed request all show the same message, so the form can't be used to learn who
 * has an account. Validation of the address format still shows, since it reveals nothing.
 */
export function ForgotPasswordForm() {
  const { requestPasswordReset } = useAuth()
  const [requested, setRequested] = useState(false)
  const inFlight = useRef(false)
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordValues, unknown, ForgotPasswordOutput>({
    resolver: zodResolver(forgotPasswordSchema),
    mode: 'onTouched',
    defaultValues: { email: '' },
  })

  async function onSubmit({ email }: ForgotPasswordOutput) {
    if (inFlight.current) return
    inFlight.current = true
    try {
      await requestPasswordReset({ email })
    } catch {
      // Deliberately ignored: the message is the same whatever happened, and the error text is
      // never shown or logged.
    }
    inFlight.current = false
    setRequested(true)
  }

  if (requested) {
    return (
      <Card className="w-full p-6 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
        >
          <MailCheck className="size-5" />
        </span>
        <h1>Check your email</h1>
        <p className="subtitle" role="status">
          {RESET_REQUESTED_MESSAGE}
        </p>
        <div className="mt-5">
          <Button asChild variant="secondary" size="sm">
            <Link to="/login">Back to sign in</Link>
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card className="w-full p-6 sm:p-8">
      <h1 className="text-center">Forgot password?</h1>
      <p className="subtitle text-center">
        Enter the email you registered with and we&rsquo;ll send a link to choose a new password.
      </p>

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="mt-5 grid gap-4"
      >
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
        <SubmitButton pending={isSubmitting} pendingLabel="Sending…">
          Send reset link
        </SubmitButton>
      </form>

      <div className="mt-5 text-center">
        <Button asChild variant="secondary" size="sm">
          <Link to="/login">Back to sign in</Link>
        </Button>
      </div>
    </Card>
  )
}
