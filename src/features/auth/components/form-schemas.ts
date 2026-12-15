import { z } from 'zod'

export const PASSWORD_MIN = 8
// bcrypt, which Supabase uses for passwords, ignores everything past 72 BYTES.
export const PASSWORD_MAX_BYTES = 72
export const DISPLAY_NAME_MIN = 2
export const DISPLAY_NAME_MAX = 40

const email = z
  .string()
  .trim()
  .toLowerCase()
  .pipe(z.email('That email address doesn\u2019t look right.'))

export const passwordBytes = (value: string) => new TextEncoder().encode(value).length

/**
 * The live hint under the password field. It applies the same rules as `registerSchema` (length
 * for the minimum, bytes for the maximum), so the hint and the validation error never disagree.
 * "That will do." is only shown when nothing is wrong, and never while an error is showing.
 */
export function passwordHint(value: string, hasError = false): string {
  if (value.length === 0) return `At least ${PASSWORD_MIN} characters.`
  if (value.length < PASSWORD_MIN) return `${PASSWORD_MIN - value.length} more to go.`
  const bytes = passwordBytes(value)
  if (bytes > PASSWORD_MAX_BYTES) {
    const over = bytes - PASSWORD_MAX_BYTES
    return `${over} ${over === 1 ? 'byte' : 'bytes'} over the ${PASSWORD_MAX_BYTES}-byte limit.`
  }
  return hasError ? '' : 'That will do.'
}

export const loginSchema = z.object({
  email,
  // Existing passwords are not re-validated against today's rules; just require something.
  password: z.string().min(1, 'Enter your password.'),
})

// The rule for any password the user chooses (sign-up and password reset). Not trimmed: spaces are
// legitimate password characters.
const newPassword = z
  .string()
  .min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`)
  .refine((value) => passwordBytes(value) <= PASSWORD_MAX_BYTES, {
    message: `That password is too long (the limit is ${PASSWORD_MAX_BYTES} bytes).`,
  })

const confirmationMatches = {
  path: ['confirmPassword'],
  message: 'The passwords don\u2019t match.',
}

export const registerSchema = z
  .object({
    displayName: z
      .string()
      .trim()
      .min(DISPLAY_NAME_MIN, `Use at least ${DISPLAY_NAME_MIN} characters.`)
      .max(DISPLAY_NAME_MAX, `Use at most ${DISPLAY_NAME_MAX} characters.`),
    email,
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, confirmationMatches)

export const forgotPasswordSchema = z.object({ email })

export const resetPasswordSchema = z
  .object({
    password: newPassword,
    confirmPassword: z.string(),
  })
  .refine((values) => values.password === values.confirmPassword, confirmationMatches)

export type LoginValues = z.input<typeof loginSchema>
export type LoginOutput = z.output<typeof loginSchema>
export type RegisterValues = z.input<typeof registerSchema>
export type RegisterOutput = z.output<typeof registerSchema>
export type ForgotPasswordValues = z.input<typeof forgotPasswordSchema>
export type ForgotPasswordOutput = z.output<typeof forgotPasswordSchema>
export type ResetPasswordValues = z.input<typeof resetPasswordSchema>
export type ResetPasswordOutput = z.output<typeof resetPasswordSchema>
