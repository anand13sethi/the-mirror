/**
 * The one place that turns dates into the short words the app shows. A moment (`timestamptz`) is
 * shown in the reader's time zone; a calendar day (`YYYY-MM-DD`, an IST day or a Monday) has no time
 * zone, so it is formatted in UTC and never shifts. Invalid input shows a neutral word, not a bad date.
 */

const SHORT_DAY = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  timeZone: 'UTC',
})

/** Local date and time, e.g. "15 Dec, 6:40 pm". */
export function formatDateTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return 'Unknown time'
  return date.toLocaleString('en-GB', {
    hour12: true,
    day: 'numeric',
    month: 'short',
    hour: 'numeric',
    minute: '2-digit',
  })
}

/** "14 Dec" for a `YYYY-MM-DD` day. */
export function formatShortDay(day: string): string {
  const date = new Date(`${day}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? 'Unknown day' : SHORT_DAY.format(date)
}

/** "14 to 20 Dec" for the Monday that starts a week, or "28 Dec to 3 Jan" across a month. */
export function formatWeekRange(weekStart: string): string {
  const start = new Date(`${weekStart}T00:00:00Z`)
  if (Number.isNaN(start.getTime())) return 'Unknown week'
  const end = new Date(start.getTime() + 6 * 86_400_000)
  const [first = '', last = ''] = [start, end].map((date) => SHORT_DAY.format(date))
  const sameMonth = start.getUTCMonth() === end.getUTCMonth()
  return sameMonth ? `${start.getUTCDate()} to ${last}` : `${first} to ${last}`
}
