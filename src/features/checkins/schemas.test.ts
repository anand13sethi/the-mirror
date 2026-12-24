import { describe, expect, it } from 'vitest'
import {
  bodyCheckinSchema,
  dailyCheckinSchema,
  isLongSleep,
  stepsFromRaw,
  stepsSuggestion,
  toNumberOrNull,
  toStepsK,
  toWorkout,
} from './schemas'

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

  it.each(['1000', '8500', '12000', '100000'])(
    'reads %s as a raw step count and accepts it',
    (stepsK) => {
      expect(dailyCheckinSchema.safeParse({ ...blankDaily, stepsK }).success).toBe(true)
    },
  )

  it.each([
    ['100001', 'Steps (thousands) must be from 0 to 100.'],
    ['8500.5', 'A step count must be a whole number.'],
    ['500', 'Steps (thousands) must be from 0 to 100.'],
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

describe('raw step counts', () => {
  it('converts a count to thousands, cutting down so 7999 steps never reads as 8K', () => {
    expect(stepsFromRaw(8500)).toBe(8.5)
    expect(stepsFromRaw(7999)).toBe(7.99)
    expect(stepsFromRaw(1000)).toBe(1)
    expect(stepsFromRaw(12345)).toBe(12.34)
  })

  it('turns the field into thousands for the database, and keeps a blank as null', () => {
    expect(toStepsK('')).toBeNull()
    expect(toStepsK('8.5')).toBe(8.5)
    expect(toStepsK('0')).toBe(0)
    expect(toStepsK('8500')).toBe(8.5)
  })

  it('suggests thousands only for a whole count of 1000 or more', () => {
    expect(stepsSuggestion('8500')).toEqual({ text: '8500 → 8.5K?', stepsK: 8.5 })
    expect(stepsSuggestion(' 12000 ')).toEqual({ text: '12000 → 12K?', stepsK: 12 })
    expect(stepsSuggestion('8.5')).toBeNull()
    expect(stepsSuggestion('999')).toBeNull()
    expect(stepsSuggestion('')).toBeNull()
    expect(stepsSuggestion('8500.5')).toBeNull()
    expect(stepsSuggestion('abc')).toBeNull()
  })
})

describe('isLongSleep', () => {
  it('flags only more than 14 hours', () => {
    expect(isLongSleep('14')).toBe(false)
    expect(isLongSleep('14.01')).toBe(true)
    expect(isLongSleep('')).toBe(false)
    expect(isLongSleep('abc')).toBe(false)
  })
})
