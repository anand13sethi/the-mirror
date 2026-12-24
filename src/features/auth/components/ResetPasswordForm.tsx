import { zodResolver } from '@hookform/resolvers/zod'
import { CircleCheck, KeyRound } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { FullPageLoading } from '@/components/common/FullPageLoading'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { toAppError } from '@/lib/errors'
import { useAuth } from '../hooks/use-auth'
import {
  passwordHint,
  resetPasswordSchema,
  type ResetPasswordOutput,
  type ResetPasswordValues,
} from './form-schemas'

/** How long the success message stays up before moving on to Home. */
export const SUCCESS_DELAY_MS = 1500

/**
 * The page a reset link opens. The link's code is exchanged for a session by the client on page
 * load, and that exchange reports `passwordRecovery`. The form shows only then: a signed-in person
 * who just typed the address is told to use the "Forgot password" email instead, so a left-open
 * session cannot change the password from here. Without a session, the link has expired or was not
 * valid, and the page says so.
 */
export function ResetPasswordForm() {
  const { status, passwordRecovery, updatePassword } = useAuth()
  const navigate = useNavigate()
  const [updated, setUpdated] = useState(false)
  const inFlight = useRef(false)
  const {
    register,
    handleSubmit,
    setError,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ResetPasswordValues, unknown, ResetPasswordOutput>({
    resolver: zodResolver(resetPasswordSchema),
    mode: 'onTouched',
    defaultValues: { password: '', confirmPassword: '' },
  })
  const password = useWatch({ control, name: 'password' })

  useEffect(() => {
    if (!updated) return
    const timer = window.setTimeout(() => navigate('/home', { replace: true }), SUCCESS_DELAY_MS)
    return () => window.clearTimeout(timer)
  }, [updated, navigate])

  async function onSubmit({ password }: ResetPasswordOutput) {
    if (inFlight.current) return
    inFlight.current = true
    try {
      await updatePassword({ password })
      setUpdated(true)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    } finally {
      inFlight.current = false
    }
  }

  // The session is read from the client, which finishes the code exchange before it reports.
  if (status === 'loading') return <FullPageLoading />

  if (updated) {
    return (
      <Card className="w-full p-6 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-accent text-accent-foreground"
        >
          <CircleCheck className="size-5" />
        </span>
        <h1>Password updated</h1>
        <p className="subtitle" role="status">
          Your new password is saved. Taking you to Home.
        </p>
      </Card>
    )
  }

  if (status !== 'authenticated') {
    return (
      <Card className="w-full p-6 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-destructive-soft text-destructive"
        >
          <KeyRound className="size-5" />
        </span>
        <h1>Link expired or invalid</h1>
        <p className="subtitle">
          This reset link has expired or isn&rsquo;t valid. Reset links work once, in the browser
          you requested them from. Request a new one and open it there.
        </p>
        <div className="mt-5">
          <Button asChild>
            <Link to="/forgot-password">Request a new link</Link>
          </Button>
        </div>
      </Card>
    )
  }

  if (!passwordRecovery) {
    return (
      <Card className="w-full p-6 text-center sm:p-8">
        <span
          aria-hidden="true"
          className="mx-auto mb-3 grid size-12 place-items-center rounded-full bg-soft text-accent-foreground"
        >
          <KeyRound className="size-5" />
        </span>
        <h1>Use the reset email</h1>
        <p className="subtitle">
          To change your password here, ask for a reset email and open its link. Use &ldquo;Forgot
          password&rdquo; and we will send one.
        </p>
        <div className="mt-5">
          <Button asChild>
            <Link to="/forgot-password">Forgot password</Link>
          </Button>
        </div>
      </Card>
    )
  }

  return (
    <Card className="w-full p-6 sm:p-8">
      <h1 className="text-center">Set a new password</h1>
      <p className="subtitle text-center">Choose a new password for your account.</p>

      <form
        noValidate
        onSubmit={(event) => void handleSubmit(onSubmit)(event)}
        className="mt-5 grid gap-4"
      >
        <FormField
          label="New password"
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
        <SubmitButton pending={isSubmitting} pendingLabel="Saving…">
          Save new password
        </SubmitButton>
      </form>
    </Card>
  )
}
