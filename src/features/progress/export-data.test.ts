import { describe, expect, it } from 'vitest'
import { checkinsCsv, exportFileName } from './export-data'

describe('checkinsCsv', () => {
  it('has a header and one line a day, oldest first', () => {
    const csv = checkinsCsv([
      { day: '2026-12-02', sleepHours: 7.5, workout: true, stepsK: 9 },
      { day: '2026-12-01', sleepHours: 6, workout: false, stepsK: 4.5 },
    ])
    expect(csv).toBe(
      [
        'date,sleep_hours,workout,steps_thousands',
        '2026-12-01,6,no,4.5',
        '2026-12-02,7.5,yes,9',
        '',
      ].join('\n'),
    )
  })

  it('writes a blank answer as an empty cell, never a zero', () => {
    const csv = checkinsCsv([{ day: '2026-12-01', sleepHours: null, workout: null, stepsK: null }])
    expect(csv.split('\n')[1]).toBe('2026-12-01,,,')
  })

  it('keeps a real zero', () => {
    const csv = checkinsCsv([{ day: '2026-12-01', sleepHours: null, workout: false, stepsK: 0 }])
    expect(csv.split('\n')[1]).toBe('2026-12-01,,no,0')
  })

  it('is only the header for no check-ins', () => {
    expect(checkinsCsv([])).toBe('date,sleep_hours,workout,steps_thousands\n')
  })
})

describe('exportFileName', () => {
  it('has the day in the name', () => {
    expect(exportFileName('json', '2026-12-14')).toBe('themirror-my-data-2026-12-14.json')
    expect(exportFileName('csv', '2026-12-14')).toBe('themirror-my-checkins-2026-12-14.csv')
  })
})
