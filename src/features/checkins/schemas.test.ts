import { describe, expect, it } from 'vitest'
import { bodyCheckinSchema, dailyCheckinSchema, toNumberOrNull, toWorkout } from './schemas'

const blankDaily = { sleepHours: '', workout: '', stepsK: '' } as const
const blankBody = { weightKg: '', waistCm: '', bodyFatPct: '' } as const

function messageFor(
  schema: typeof dailyCheckinSchema | typeof bodyCheckinSchema,
  values: Record<string, string>,
) {
  const result = schema.safeParse(values)
  if (result.success) return null
  return result.error.issues[0]?.message ?? null
}

describe('dailyCheckinSchema', () => {
  it('accepts a fully blank check-in, since every field may be left blank', () => {
    expect(dailyCheckinSchema.safeParse(blankDaily).success).toBe(true)
  })

  it.each(['0', '6.9', '7', '7.', '.5', '24', '25', '99.99'])(
    'accepts sleep of %s hours',
    (sleepHours) => {
      expect(dailyCheckinSchema.safeParse({ ...blankDaily, sleepHours }).success).toBe(true)
    },
  )

  it.each([
    ['100', 'Sleep hours must be from 0 to 99.99.'],
    ['-1', 'Sleep hours must be a number.'],
    ['abc', 'Sleep hours must be a number.'],
    ['1e2', 'Sleep hours must be a number.'],
    ['7.123', 'Sleep hours can have at most 2 decimal places.'],
    ['99.991', 'Sleep hours can have at most 2 decimal places.'],
  ])('rejects sleep of %s', (sleepHours, message) => {
    expect(messageFor(dailyCheckinSchema, { ...blankDaily, sleepHours })).toBe(message)
  })

  it.each(['0', '8', '100'])('accepts steps of %s thousand', (stepsK) => {
    expect(dailyCheckinSchema.safeParse({ ...blankDaily, stepsK }).success).toBe(true)
  })

  it.each([
    ['100.1', 'Steps (thousands) must be from 0 to 100.'],
    ['8.25', 'Steps (thousands) can have at most 1 decimal place.'],
    ['-0.5', 'Steps (thousands) must be a number.'],
  ])('rejects steps of %s', (stepsK, message) => {
    expect(messageFor(dailyCheckinSchema, { ...blankDaily, stepsK })).toBe(message)
  })

  it('accepts only yes, no or blank for workout', () => {
    expect(dailyCheckinSchema.safeParse({ ...blankDaily, workout: 'yes' }).success).toBe(true)
    expect(dailyCheckinSchema.safeParse({ ...blankDaily, workout: 'no' }).success).toBe(true)
    expect(dailyCheckinSchema.safeParse({ ...blankDaily, workout: 'maybe' }).success).toBe(false)
  })
})

describe('bodyCheckinSchema', () => {
  it('accepts blank fields', () => {
    expect(bodyCheckinSchema.safeParse(blankBody).success).toBe(true)
  })

  it.each([
    ['weightKg', '19.9', 'Weight must be from 20 to 400.'],
    ['weightKg', '400.01', 'Weight must be from 20 to 400.'],
    ['weightKg', '80.555', 'Weight can have at most 2 decimal places.'],
    ['waistCm', '100.55', 'Waist can have at most 1 decimal place.'],
    ['waistCm', '301', 'Waist must be from 20 to 300.'],
    ['bodyFatPct', '0', 'Body fat must be from 1 to 80.'],
    ['bodyFatPct', '80.1', 'Body fat must be from 1 to 80.'],
  ])('rejects %s = %s', (field, value, message) => {
    expect(messageFor(bodyCheckinSchema, { ...blankBody, [field]: value })).toBe(message)
  })

  it('accepts values at the edges of the database ranges', () => {
    const values = { weightKg: '80.55', waistCm: '100.5', bodyFatPct: '80' }
    expect(bodyCheckinSchema.safeParse(values).success).toBe(true)
  })
})

describe('toNumberOrNull and toWorkout', () => {
  it('keeps a blank as null, never zero', () => {
    expect(toNumberOrNull('')).toBeNull()
    expect(toNumberOrNull('0')).toBe(0)
    expect(toNumberOrNull('6.5')).toBe(6.5)
  })

  it('maps the workout answer to a boolean or null', () => {
    expect(toWorkout('')).toBeNull()
    expect(toWorkout('yes')).toBe(true)
    expect(toWorkout('no')).toBe(false)
  })
})
