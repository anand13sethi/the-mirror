import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useState } from 'react'
import { describe, expect, it } from 'vitest'
import type { LatestReport, ReportMember } from '../types'
import { WeeklyReportSheet } from './WeeklyReportSheet'

const WEEK = '2026-11-02'

// Fake people, fake numbers. Alice met every target; Bob met one.
const ALICE: ReportMember = {
  userId: 'u-alice',
  displayName: 'Alice',
  sleepDays: 7,
  workoutDays: 3,
  stepsDays: 3,
  targetsHit: 3,
  score: 100,
  streak: 3,
}
const BOB: ReportMember = {
  userId: 'u-bob',
  displayName: 'Bob',
  sleepDays: 0,
  workoutDays: 5,
  stepsDays: 1,
  targetsHit: 1,
  score: 36,
  streak: 0,
}

const REPORT: LatestReport = {
  weekStart: WEEK,
  publishedAt: '2026-11-08T17:30:00Z',
  members: [BOB, ALICE],
}

/** The card owns the open state in the app; a test needs the same. */
function Harness() {
  const [open, setOpen] = useState(false)
  return <WeeklyReportSheet report={REPORT} open={open} onOpenChange={setOpen} />
}

async function openSheet() {
  render(<Harness />)
  await userEvent.click(screen.getByRole('button', { name: 'The week in full' }))
  return screen.findByRole('dialog', { name: 'The week in full' })
}

/** The list item for one member, found by the name in its heading. */
async function memberRow(name: string) {
  const heading = await screen.findByRole('heading', { level: 3, name })
  const row = heading.closest('li')
  if (!row) throw new Error(`no row for ${name}`)
  return row
}

describe('WeeklyReportSheet', () => {
  it('stays closed until the button is pressed', () => {
    render(<Harness />)
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'The week in full' })).toBeInTheDocument()
  })

  it('names the week the report covers, and says a blank counts as a miss', async () => {
    const dialog = await openSheet()
    expect(within(dialog).getByText(/2 Nov to 8 Nov/)).toBeInTheDocument()
    expect(within(dialog).getByText(/A blank counts as a miss/)).toBeInTheDocument()
  })

  it('shows each member with the streak, the score, and the three day counts against their targets', async () => {
    await openSheet()
    const alice = await memberRow('Alice')
    expect(within(alice).getByText('3 weeks')).toBeInTheDocument()
    expect(within(alice).getByText('100%')).toBeInTheDocument()
    expect(within(alice).getByText('Sleep 7 days (target 7)')).toBeInTheDocument()
    expect(within(alice).getByText('Workout 3 days (target 3)')).toBeInTheDocument()
    expect(within(alice).getByText('Steps 3 days (target 3)')).toBeInTheDocument()

    const bob = await memberRow('Bob')
    expect(within(bob).getByText('No streak yet')).toBeInTheDocument()
    expect(within(bob).getByText('36%')).toBeInTheDocument()
    expect(within(bob).getByText('Sleep 0 days (target 7)')).toBeInTheDocument()
    // Five workout days are shown as five, above the target of three; the count is never capped.
    expect(within(bob).getByText('Workout 5 days (target 3)')).toBeInTheDocument()
    // A count of one reads in the singular.
    expect(within(bob).getByText('Steps 1 day (target 3)')).toBeInTheDocument()
  })

  it('lists the members best first', async () => {
    await openSheet()
    const names = screen.getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    expect(names).toEqual(['Alice', 'Bob'])
  })

  it('shows no body metrics and no email', async () => {
    const dialog = await openSheet()
    expect(within(dialog).queryByRole('table')).not.toBeInTheDocument()
    expect(dialog.textContent).not.toMatch(/\bkg\b|\bcm\b|body fat|waist|weight|@/i)
  })

  it('closes with Escape and gives focus back to its button', async () => {
    await openSheet()
    await userEvent.keyboard('{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'The week in full' })
    await expect.poll(() => document.activeElement === button).toBe(true)
  })
})
