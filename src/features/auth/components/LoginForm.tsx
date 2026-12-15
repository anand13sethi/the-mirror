import { zodResolver } from '@hookform/resolvers/zod'
import { useRef } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useSearchParams } from 'react-router'
import { FormAlert } from '@/components/common/FormAlert'
import { FormField } from '@/components/common/FormField'
import { SubmitButton } from '@/components/common/SubmitButton'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Notice } from '@/components/ui/notice'
import { toAppError } from '@/lib/errors'
import { authPath } from '@/lib/safe-next'
import { useAuth } from '../hooks/use-auth'
import { loginSchema, type LoginOutput, type LoginValues } from './form-schemas'

/** The sign-in card. Navigation after success is PublicOnly's job: it reacts to the new session. */
export function LoginForm() {
  const { signIn, status } = useAuth()
  const [params] = useSearchParams()
  const inFlight = useRef(false)
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginValues, unknown, LoginOutput>({
    resolver: zodResolver(loginSchema),
    mode: 'onTouched',
    defaultValues: { email: '', password: '' },
  })

  async function onSubmit(values: LoginOutput) {
    if (inFlight.current) return // a second Enter press before the first request finished
    inFlight.current = true
    try {
      await signIn(values)
    } catch (error) {
      setError('root', { message: toAppError(error).message })
    } finally {
      inFlight.current = false
    }
  }

  const showVerifiedNotice = params.get('verified') === '1' && status === 'unauthenticated'

  return (
    <Card className="w-full p-6 sm:p-8">
      <h1 className="text-center">Sign in</h1>
      <p className="subtitle text-center">Your group has been keeping score without you.</p>

      {showVerifiedNotice && (
        <Notice className="mt-4">
          If you confirmed your email on another device, sign in here.
        </Notice>
      )}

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
        <FormField
          label="Password"
          type="password"
          autoComplete="current-password"
          error={errors.password?.message}
          {...register('password')}
        />
        {errors.root?.message && <FormAlert message={errors.root.message} />}
        <SubmitButton pending={isSubmitting} pendingLabel="Signing in…">
          Sign in
        </SubmitButton>
      </form>

      <div className="mt-4 text-center">
        <Button asChild variant="ghost" size="sm">
          <Link to="/forgot-password">Forgot password?</Link>
        </Button>
      </div>

      <div className="mt-5 text-center">
        <Button asChild variant="secondary" size="sm">
          <Link to={authPath('/register', params.get('next'))}>New here? Register</Link>
        </Button>
      </div>
    </Card>
  )
}
