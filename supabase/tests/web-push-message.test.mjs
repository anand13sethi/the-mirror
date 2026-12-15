// @vitest-environment node
// The phone message kinds must match the database check and the app's list. Kinds are added in three
// places (the notifications migration, the app, and the Edge Function); this test fails when they drift.
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { KINDS, isKind, messageFor } from '../functions/send-push/message.ts'
import { NOTIFICATION_KINDS } from '../../src/features/notifications/types/index.ts'
import { migrationFiles } from './harness.mjs'

/**
 * The kinds the database allows now: the newest notifications_kind_check across every migration,
 * since a later migration rebuilds the check to add kinds.
 */
function databaseKinds() {
  const pattern = /notifications_kind_check check \(\s*kind in \(([\s\S]*?)\)\s*\)/g
  let latest = null
  for (const file of migrationFiles()) {
    const sql = readFileSync(join(import.meta.dirname, '..', 'migrations', file), 'utf8')
    for (const match of sql.matchAll(pattern)) latest = match[1]
  }
  if (latest === null) throw new Error('kind check not found in any migration')
  return [...latest.matchAll(/'([a-z_]+)'/g)].map((match) => match[1])
}

describe('notification kinds', () => {
  it('match the database check, the app, and the phone messages', () => {
    expect([...KINDS].sort()).toEqual([...databaseKinds()].sort())
    expect([...KINDS].sort()).toEqual([...NOTIFICATION_KINDS].sort())
  })

  it('accept only known kinds', () => {
    expect(isKind('reaction')).toBe(true)
    expect(isKind('something_new')).toBe(false)
    expect(isKind(undefined)).toBe(false)
  })

  it('have a short phone message for each kind, with no name and no placeholder', () => {
    for (const kind of KINDS) {
      const message = messageFor(kind)
      expect(message.length).toBeGreaterThan(10)
      expect(message.length).toBeLessThanOrEqual(70)
      expect(message).not.toMatch(/\{who\}|@/)
    }
  })
})
