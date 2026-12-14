import { act, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { OfflineBanner } from '@/components/common/OfflineBanner'

function setOnLine(value: boolean) {
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(value)
}

afterEach(() => {
  vi.restoreAllMocks()
})

describe('OfflineBanner', () => {
  it('renders an empty live region, and no message, while online', () => {
    setOnLine(true)
    render(<OfflineBanner />)
    const region = screen.getByRole('status')
    expect(region).toHaveAttribute('aria-live', 'polite')
    expect(region).toBeEmptyDOMElement()
  })

  it('shows an honest message while offline', () => {
    setOnLine(false)
    render(<OfflineBanner />)
    expect(screen.getByRole('status')).toHaveTextContent(
      'You’re offline. What you see may be out of date.',
    )
    expect(screen.getByRole('status')).not.toHaveTextContent(/saved/i)
  })

  it('appears and disappears with the connection, in the same live region', () => {
    setOnLine(true)
    render(<OfflineBanner />)
    const region = screen.getByRole('status')
    act(() => {
      setOnLine(false)
      window.dispatchEvent(new Event('offline'))
    })
    expect(screen.getByRole('status')).toBe(region)
    expect(region).toHaveTextContent(/offline/)
    act(() => {
      setOnLine(true)
      window.dispatchEvent(new Event('online'))
    })
    expect(region).toBeEmptyDOMElement()
  })
})
