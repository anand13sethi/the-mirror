import { z } from 'zod'

// Accepts "7", "7.", "6.5" and ".5". Signs, exponents and separators are not numbers here.
const DECIMAL = /^(\d+\.?\d*|\.\d+)$/

type DecimalRule = { label: string; min: number; max: number; maxDecimals: number }

/**
 * A number field that may be left blank. Kept as text so the form can show what was typed; the
 * caller turns it into a number (or `null` when blank) with `toNumberOrNull`.
 */
function decimalField({ label, min, max, maxDecimals }: DecimalRule) {
  return z
    .string()
    .trim()
    .superRefine((value, ctx) => {
      if (value === '') return
      if (!DECIMAL.test(value)) {
        ctx.addIssue({ code: 'custom', message: `${label} must be a number.` })
        return
      }
      const decimals = value.split('.')[1]?.length ?? 0
      if (decimals > maxDecimals) {
        const places = maxDecimals === 1 ? 'place' : 'places'
        ctx.addIssue({
          code: 'custom',
          message: `${label} can have at most ${maxDecimals} decimal ${places}.`,
        })
        return
      }
      const amount = Number(value)
      if (amount < min || amount > max) {
        ctx.addIssue({ code: 'custom', message: `${label} must be from ${min} to ${max}.` })
      }
    })
}

/** The ranges match the database checks in the core schema migration. */
export const dailyCheckinSchema = z.object({
  // Any zero or positive number of hours. The column holds up to 99.99 (numeric(4, 2)); a day counts as a sleep hit at 7 hours or more.
  sleepHours: decimalField({ label: 'Sleep hours', min: 0, max: 99.99, maxDecimals: 2 }),
  workout: z.enum(['', 'yes', 'no']),
  stepsK: decimalField({ label: 'Steps (thousands)', min: 0, max: 100, maxDecimals: 1 }),
})

export const bodyCheckinSchema = z.object({
  weightKg: decimalField({ label: 'Weight', min: 20, max: 400, maxDecimals: 2 }),
  waistCm: decimalField({ label: 'Waist', min: 20, max: 300, maxDecimals: 1 }),
  bodyFatPct: decimalField({ label: 'Body fat', min: 1, max: 80, maxDecimals: 1 }),
})

export type DailyCheckinValues = z.input<typeof dailyCheckinSchema>
export type BodyCheckinValues = z.input<typeof bodyCheckinSchema>

/** Blank stays `null`: a blank is never stored as zero. */
export function toNumberOrNull(value: string): number | null {
  return value === '' ? null : Number(value)
}

export function toWorkout(value: DailyCheckinValues['workout']): boolean | null {
  if (value === '') return null
  return value === 'yes'
}
