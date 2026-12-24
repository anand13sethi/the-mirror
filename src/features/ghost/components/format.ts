const DATE: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'short', year: 'numeric' }
const DATE_TIME: Intl.DateTimeFormatOptions = { ...DATE, hour: 'numeric', minute: '2-digit' }

// Invalid input reads as "unknown" rather than printing a bad date.
function format(iso: string, options: Intl.DateTimeFormatOptions): string | null {
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date.toLocaleString(undefined, options)
}

/** e.g. "15 Dec 2026", or "an unknown date". Used after "Joined". */
export function formatDate(iso: string): string {
  return format(iso, DATE) ?? 'an unknown date'
}

/** e.g. "15 Dec 2026, 6:40 PM", or "at an unknown time". Used after "Signed up" and in lists. */
export function formatDateTime(iso: string): string {
  return format(iso, DATE_TIME) ?? 'at an unknown time'
}

/** An IST calendar day (YYYY-MM-DD) as a date, without letting the time zone move it, e.g. "15 Dec 2026". */
export function formatDay(day: string): string {
  const [year, month, date] = day.split('-').map(Number)
  if (!year || !month || !date) return 'an unknown date'
  return new Date(year, month - 1, date).toLocaleDateString(undefined, DATE)
}
