import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { istDay, istWeekStart, type BodyCheckin } from '@/features/checkins'
import { fakeCheckinService } from '@/test/fake-checkin-service'
import { renderUpdatePage, TEST_USER } from '../test-render'

const { toast } = vi.hoisted(() => ({ toast: vi.fn() }))
vi.mock('sonner', () => ({ toast }))

const entry = '/update?mode=metrics'
const thisWeek = istWeekStart(istDay())

const baseline: BodyCheckin = {
  id: 'b0',
  weekStart: '2026-01-05',
  isJoin: true,
  weightKg: 82,
  waistCm: 90,
  bodyFatPct: null,
}
const weekly = (overrides: Partial<BodyCheckin> = {}): BodyCheckin => ({
  id: 'b1',
  weekStart: thisWeek,
  isJoin: false,
  weightKg: 80.5,
  waistCm: null,
  bodyFatPct: 18.2,
  ...overrides,
})

describe('Metrics mode', () => {
  beforeEach(() => toast.mockClear())

  it('says up front that body metrics are private', async () => {
    renderUpdatePage({ entry, body: [baseline] })
    expect(
      await screen.findByText(
        'Only you can see these. They never appear in the circle or any ranking.',
      ),
    ).toBeInTheDocument()
  })

  it('shows this week’s form when a baseline exists: weight, waist and body fat only', async () => {
    renderUpdatePage({ entry, body: [baseline] })
    expect(await screen.findByLabelText('Weight (kg)')).toBeInTheDocument()
    expect(screen.getByLabelText('Waist (cm)')).toBeInTheDocument()
    expect(screen.getByLabelText('Body fat (%)')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Save weekly check-in' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save baseline' })).not.toBeInTheDocument()
  })

  it('has none of the daily check-in fields', async () => {
    renderUpdatePage({ entry, body: [baseline] })
    await screen.findByLabelText('Weight (kg)')
    expect(screen.queryByLabelText(/sleep/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/workout/i)).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/steps/i)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /save today/i })).not.toBeInTheDocument()
  })

  it('saves the weekly values for this IST week, then shows a calm saved state and a toast', async () => {
    const { checkins } = renderUpdatePage({ entry, body: [baseline] })
    await userEvent.type(await screen.findByLabelText('Weight (kg)'), '80.5')
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    await waitFor(() =>
      expect(checkins.saveBodyCheckin).toHaveBeenCalledWith({
        userId: TEST_USER.id,
        weekStart: thisWeek,
        isJoin: false,
        weightKg: 80.5,
        waistCm: null,
        bodyFatPct: null,
      }),
    )
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Saved for this week' }),
    ).toBeInTheDocument()
    expect(toast).toHaveBeenCalledWith('Saved. One less thing to negotiate with yourself.', {
      id: 'body-checkin-saved',
    })
    expect(screen.queryByLabelText('Weight (kg)')).not.toBeInTheDocument()
  })

  it('keeps the validation: a weight out of range is not saved', async () => {
    const { checkins } = renderUpdatePage({ entry, body: [baseline] })
    await userEvent.type(await screen.findByLabelText('Weight (kg)'), '19')
    await userEvent.click(screen.getByRole('button', { name: 'Save weekly check-in' }))
    expect(await screen.findByText('Weight must be from 20 to 400.')).toBeInTheDocument()
    expect(checkins.saveBodyCheckin).not.toHaveBeenCalled()
    expect(toast).not.toHaveBeenCalled()
  })

  it('shows “Saved for this week” with the values, and “Not logged” for a blank, never a zero', async () => {
    renderUpdatePage({ entry, body: [baseline, weekly()] })
    expect(
      await screen.findByRole('heading', { level: 2, name: 'Saved for this week' }),
    ).toBeInTheDocument()
    expect(screen.getByText('80.5 kg')).toBeInTheDocument()
    expect(screen.getByText('18.2 %')).toBeInTheDocument()
    expect(screen.getByText('Not logged')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Save weekly check-in' })).not.toBeInTheDocument()
  })

  it('does not count last week’s check-in as this week’s', async () => {
    renderUpdatePage({ entry, body: [baseline, weekly({ weekStart: '2026-01-12' })] })
    expect(await screen.findByLabelText('Weight (kg)')).toBeInTheDocument()
  })

  describe('with no baseline yet', () => {
    it('shows the baseline form first, with kind copy', async () => {
      renderUpdatePage({ entry })
      expect(
        await screen.findByText('A starting point. Every field is optional.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Save baseline' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Save weekly check-in' })).not.toBeInTheDocument()
    })

    it('saves the baseline as a join entry, then moves on to this week', async () => {
      const { checkins } = renderUpdatePage({ entry })
      await userEvent.type(await screen.findByLabelText('Weight (kg)'), '82')
      await userEvent.click(screen.getByRole('button', { name: 'Save baseline' }))
      await waitFor(() =>
        expect(checkins.saveBodyCheckin).toHaveBeenCalledWith(
          expect.objectContaining({ isJoin: true, weightKg: 82, weekStart: thisWeek }),
        ),
      )
      expect(
        await screen.findByRole('button', { name: 'Save weekly check-in' }),
      ).toBeInTheDocument()
      expect(toast).toHaveBeenCalledWith('Saved. One less thing to negotiate with yourself.', {
        id: 'body-checkin-saved',
      })
    })

    it('lets the person continue straight to this week’s values, and come back', async () => {
      const { checkins } = renderUpdatePage({ entry })
      await userEvent.click(
        await screen.findByRole('button', { name: 'Continue to this week’s values' }),
      )
      expect(
        await screen.findByRole('button', { name: 'Save weekly check-in' }),
      ).toBeInTheDocument()
      await userEvent.click(screen.getByRole('button', { name: 'Add your starting point first' }))
      expect(await screen.findByRole('button', { name: 'Save baseline' })).toBeInTheDocument()
      expect(checkins.saveBodyCheckin).not.toHaveBeenCalled()
    })
  })

  it('shows a calm error, with a way to retry, when the values cannot be read', async () => {
    const checkins = fakeCheckinService({ body: [baseline] })
    checkins.listBodyCheckins.mockRejectedValueOnce(new Error('boom'))
    renderUpdatePage({ entry, checkins })
    const alert = await screen.findByRole('alert')
    expect(alert).not.toHaveTextContent('boom')
    await userEvent.click(within(alert).getByRole('button', { name: 'Try again' }))
    expect(await screen.findByLabelText('Weight (kg)')).toBeInTheDocument()
  })
})
