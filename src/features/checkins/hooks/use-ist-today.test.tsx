import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useCheckinOpen, useIstToday } from './use-ist-today'

// 18:20 UTC on 15 December is 23:50 IST: five minutes before the cut-off.
const BEFORE_CUT_OFF = new Date('2026-12-15T18:20:00Z')

beforeEach(() => {
  vi.useFakeTimers()
  vi.setSystemTime(BEFORE_CUT_OFF)
})

afterEach(() => vi.useRealTimers())

describe('useIstToday', () => {
  it('is the IST day', () => {
    const { result } = renderHook(() => useIstToday())
    expect(result.current).toBe('2026-12-15')
  })

  it('moves to the next day by itself at midnight IST, with the app left open', () => {
    const { result } = renderHook(() => useIstToday())
    act(() => {
      vi.advanceTimersByTime(9 * 60_000)
    })
    expect(result.current).toBe('2026-12-15')
    act(() => {
      vi.advanceTimersByTime(2 * 60_000)
    })
    expect(result.current).toBe('2026-12-16')
  })

  it('catches up when the app becomes visible again after sleeping through midnight', () => {
    const { result } = renderHook(() => useIstToday())
    // A suspended phone app: the clock moves on but no timer ran.
    vi.setSystemTime(new Date('2026-12-16T05:00:00Z'))
    expect(result.current).toBe('2026-12-15')
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(result.current).toBe('2026-12-16')
  })

  it('stops its timer when nothing shows the day any more', () => {
    const { unmount } = renderHook(() => useIstToday())
    unmount()
    expect(vi.getTimerCount()).toBe(0)
  })
})

describe('useCheckinOpen', () => {
  it('turns false at 23:55 IST and true again at midnight', () => {
    const { result } = renderHook(() => useCheckinOpen())
    expect(result.current).toBe(true)
    act(() => {
      vi.advanceTimersByTime(5 * 60_000 + 100)
    })
    expect(result.current).toBe(false)
    act(() => {
      vi.advanceTimersByTime(5 * 60_000)
    })
    expect(result.current).toBe(true)
  })

  it('shares one timer between every component that asks', () => {
    renderHook(() => useCheckinOpen())
    renderHook(() => useIstToday())
    expect(vi.getTimerCount()).toBe(1)
  })
})
