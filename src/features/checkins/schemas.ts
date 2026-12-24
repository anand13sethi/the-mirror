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

/** Steps typed as this number or more are a raw count ("8500"), not thousands. */
export const RAW_STEPS_FROM = 1000
const RAW_STEPS_MAX = 100_000
const STEPS_LABEL = 'Steps (thousands)'

/** Steps in thousands from a raw count: 8500 is 8.5. Cut down, so 7999 steps never reads as 8K. */
export function stepsFromRaw(count: number): number {
  return Math.floor(count / 10) / 100
}

/**
 * The steps field: thousands ("8.5"), or a raw count from 1000 up ("8500"), which is read as steps
 * and shown back as thousands. Anything from 1 to 999 stays a mistake: "500" is not clearly either.
 */
const stepsField = z
  .string()
  .trim()
  .superRefine((value, ctx) => {
    if (value === '') return
    if (!DECIMAL.test(value)) {
      ctx.addIssue({ code: 'custom', message: `${STEPS_LABEL} must be a number.` })
      return
    }
    const amount = Number(value)
    if (amount >= RAW_STEPS_FROM) {
      if (!Number.isInteger(amount)) {
        ctx.addIssue({ code: 'custom', message: 'A step count must be a whole number.' })
      } else if (amount > RAW_STEPS_MAX) {
        ctx.addIssue({ code: 'custom', message: `${STEPS_LABEL} must be from 0 to 100.` })
      }
      return
    }
    if ((value.split('.')[1]?.length ?? 0) > 1) {
      ctx.addIssue({ code: 'custom', message: `${STEPS_LABEL} can have at most 1 decimal place.` })
      return
    }
    if (amount > 100) {
      ctx.addIssue({ code: 'custom', message: `${STEPS_LABEL} must be from 0 to 100.` })
    }
  })

/** The ranges match the database checks in the core schema migration. */
export const dailyCheckinSchema = z.object({
  // Any zero or positive number of hours. The column holds up to 99.99 (numeric(4, 2)); a day counts as a sleep hit at 7 hours or more.
  sleepHours: decimalField({ label: 'Sleep hours', min: 0, max: 99.99, maxDecimals: 2 }),
  workout: z.enum(['', 'yes', 'no']),
  stepsK: stepsField,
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

/** The steps field as thousands for the database: a raw count is converted, a blank stays null. */
export function toStepsK(value: string): number | null {
  if (value === '') return null
  const amount = Number(value)
  return amount >= RAW_STEPS_FROM ? stepsFromRaw(amount) : amount
}

/** "8.5" for 8.5, "8.51" for 8.51: no trailing zeros. */
function thousands(stepsK: number): string {
  return String(Number(stepsK.toFixed(2)))
}

/** A hint for a raw count typed in the thousands field: "8500 → 8.5K?". Null for anything else. */
export function stepsSuggestion(value: string): { text: string; stepsK: number } | null {
  const trimmed = value.trim()
  if (!DECIMAL.test(trimmed)) return null
  const amount = Number(trimmed)
  if (amount < RAW_STEPS_FROM || amount > RAW_STEPS_MAX || !Number.isInteger(amount)) return null
  const stepsK = stepsFromRaw(amount)
  return { text: `${trimmed} → ${thousands(stepsK)}K?`, stepsK }
}

/** Sleep over this many hours is probably a typo; the form says so, gently, and still saves it. */
export const LONG_SLEEP_HOURS = 14

export function isLongSleep(value: string): boolean {
  return DECIMAL.test(value.trim()) && Number(value) > LONG_SLEEP_HOURS
}

export function toWorkout(value: DailyCheckinValues['workout']): boolean | null {
  if (value === '') return null
  return value === 'yes'
}
