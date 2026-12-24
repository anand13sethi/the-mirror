import { QueryClient } from '@tanstack/react-query'
import { render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { AppError } from '@/lib/errors'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { fakeProgressService } from '@/test/fake-progress-service'
import { TestProviders } from '@/test/TestProviders'
import { ExportSection } from './ExportSection'

const PINNED_NOW = new Date('2026-12-15T10:00:00+05:30')

function renderExport(progress = fakeProgressService()) {
  render(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
      progressService={progress}
    >
      <ExportSection />
    </TestProviders>,
  )
  return progress
}

let blobs: Blob[]
let downloads: string[]

beforeEach(() => {
  vi.setSystemTime(PINNED_NOW)
  blobs = []
  downloads = []
  URL.createObjectURL = vi.fn((blob: Blob) => {
    blobs.push(blob)
    return 'blob:fake'
  })
  URL.revokeObjectURL = vi.fn()
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (
    this: HTMLAnchorElement,
  ) {
    downloads.push(this.download)
  })
})

afterEach(() => {
  vi.restoreAllMocks()
})

describe('ExportSection (on Profile)', () => {
  it('reads nothing until a button is pressed, and says no email is in the file', () => {
    const progress = renderExport()
    expect(progress.exportMyData).not.toHaveBeenCalled()
    expect(screen.getByRole('heading', { level: 2, name: 'Export my data' })).toBeInTheDocument()
    expect(screen.getByText(/no email address is in the file/)).toBeInTheDocument()
  })

  it('downloads everything as one JSON file named with the day', async () => {
    const progress = renderExport(
      fakeProgressService({
        checkins: [{ day: '2026-12-14', sleepHours: 7, workout: true, stepsK: 9 }],
      }),
    )
    await userEvent.click(screen.getByRole('button', { name: /Download everything/ }))
    await waitFor(() => expect(downloads).toEqual(['themirror-my-data-2026-12-15.json']))
    expect(progress.exportMyData).toHaveBeenCalledTimes(1)
    expect(blobs[0]?.type).toBe('application/json')
    const text = await blobs[0]?.text()
    expect(JSON.parse(text ?? '')).toMatchObject({ daily_checkins: [{ day: '2026-12-14' }] })
    expect(text).not.toContain(TEST_USER.email)
    expect(await screen.findByText('Your data was saved as a JSON file.')).toBeInTheDocument()
  })

  it('downloads the check-ins as CSV, with a missing reading as an empty cell, never a zero', async () => {
    renderExport(
      fakeProgressService({
        checkins: [
          { day: '2026-12-14', sleepHours: null, workout: false, stepsK: null },
          { day: '2026-12-13', sleepHours: 7.5, workout: true, stepsK: 8 },
        ],
      }),
    )
    await userEvent.click(screen.getByRole('button', { name: /Check-ins only/ }))
    await waitFor(() => expect(downloads).toEqual(['themirror-my-checkins-2026-12-15.csv']))
    expect(blobs[0]?.type).toBe('text/csv')
    expect(await blobs[0]?.text()).toBe(
      [
        'date,sleep_hours,workout,steps_thousands',
        '2026-12-13,7.5,yes,8',
        '2026-12-14,,no,',
        '',
      ].join('\n'),
    )
  })

  it('shows a safe message, and saves nothing, when the export fails', async () => {
    const progress = fakeProgressService()
    progress.exportMyData.mockRejectedValue(new AppError('network'))
    renderExport(progress)
    await userEvent.click(screen.getByRole('button', { name: /Download everything/ }))
    expect(await screen.findByRole('alert')).toHaveTextContent(/couldn.t reach the server/i)
    expect(downloads).toEqual([])
  })
})
