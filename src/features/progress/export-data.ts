import type { ExportCheckin } from './types'

/** The CSV file's columns. A blank answer is an empty cell: never a zero. */
const HEADER = 'date,sleep_hours,workout,steps_thousands'

/** A cell that cannot break the row: quoted when it holds a comma, a quote or a line break. */
function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

function workoutCell(workout: boolean | null): string {
  if (workout === null) return ''
  return workout ? 'yes' : 'no'
}

/** The caller's daily check-ins as CSV, oldest day first. Missing readings are empty cells. */
export function checkinsCsv(rows: readonly ExportCheckin[]): string {
  const lines = [...rows]
    .sort((a, b) => a.day.localeCompare(b.day))
    .map((row) =>
      [
        cell(row.day),
        row.sleepHours === null ? '' : String(row.sleepHours),
        workoutCell(row.workout),
        row.stepsK === null ? '' : String(row.stepsK),
      ].join(','),
    )
  return `${[HEADER, ...lines].join('\n')}\n`
}

/** The file names, with the day in them: `themirror-my-data-2026-12-14.json`. */
export function exportFileName(kind: 'json' | 'csv', today: string): string {
  return kind === 'json' ? `themirror-my-data-${today}.json` : `themirror-my-checkins-${today}.csv`
}
