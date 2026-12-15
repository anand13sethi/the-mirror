import type { BodyCheckin } from './types'

/** The one baseline (join) entry, if it has been saved. */
export function baselineOf(rows: BodyCheckin[]): BodyCheckin | undefined {
  return rows.find((row) => row.isJoin)
}

/** The weekly (not baseline) entry for the week that starts on `weekStart`, if it is saved. */
export function weeklyOf(rows: BodyCheckin[], weekStart: string): BodyCheckin | undefined {
  return rows.find((row) => !row.isJoin && row.weekStart === weekStart)
}
