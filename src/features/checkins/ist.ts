// Dates for the whole app run on Indian Standard Time. Days are plain `YYYY-MM-DD` strings. IST has
// no daylight saving, so its offset (+05:30) is fixed. The database (`ist_today()`, `week_start()`)
// makes the final decision; these helpers only pick the day to send.

const IST_DAY = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Kolkata',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
})

const DAY_MS = 86_400_000

/** The IST calendar day of `now`, as `YYYY-MM-DD`. */
export function istDay(now: Date = new Date()): string {
  return IST_DAY.format(now)
}

/** The day `delta` days after `day` (negative goes back). Pure calendar arithmetic. */
export function addDays(day: string, delta: number): string {
  return new Date(Date.parse(`${day}T00:00:00Z`) + delta * DAY_MS).toISOString().slice(0, 10)
}

/** The Monday that starts the week (Monday to Sunday) containing `day`. */
export function istWeekStart(day: string): string {
  const sundayFirst = new Date(`${day}T00:00:00Z`).getUTCDay()
  return addDays(day, -((sundayFirst + 6) % 7))
}

/** The seven days of the week that starts on `weekStart`. */
export function istWeekDays(weekStart: string): string[] {
  return Array.from({ length: 7 }, (_, index) => addDays(weekStart, index))
}

/** The instant that IST midnight starts `day`, as an ISO string for timestamp filters. */
export function istDayStart(day: string): string {
  return new Date(`${day}T00:00:00+05:30`).toISOString()
}

const MINUTE_MS = 60_000
const IST_OFFSET_MINUTES = 330

/** When today's check-in closes, as minutes after IST midnight: 23:55. Mirrors the database. */
export const CHECKIN_CLOSES_AT_MINUTE = 23 * 60 + 55

function istMinuteOfDay(now: Date): number {
  return (Math.floor(now.getTime() / MINUTE_MS) + IST_OFFSET_MINUTES) % 1440
}

/** Whether today's check-in can still be saved at `now`: until 23:55 IST. */
export function isCheckinOpen(now: Date = new Date()): boolean {
  return istMinuteOfDay(now) < CHECKIN_CLOSES_AT_MINUTE
}

/** Milliseconds from `now` to the next moment the IST day or the check-in window changes. */
export function msUntilNextIstBoundary(now: Date = new Date()): number {
  const minute = istMinuteOfDay(now)
  const nextMinute = minute < CHECKIN_CLOSES_AT_MINUTE ? CHECKIN_CLOSES_AT_MINUTE : 1440
  const intoMinute = now.getTime() % MINUTE_MS
  return (nextMinute - minute) * MINUTE_MS - intoMinute
}
