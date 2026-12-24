import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  startPwa,
  UPDATE_CHECK_INTERVAL_MS,
  VISIBILITY_CHECK_MIN_GAP_MS,
  type RegisterOptions,
} from '@/app/pwa/pwa-controller'

function setup(overrides: Partial<Parameters<typeof startPwa>[0]> = {}) {
  let options: RegisterOptions = {}
  const updateSW = vi.fn(() => Promise.resolve())
  const register = vi.fn((given: RegisterOptions) => {
    options = given
    return updateSW
  })
  const showUpdatePrompt = vi.fn<(reload: () => void, onDismiss: () => void) => void>()
  const visible: DocumentVisibilityState = 'visible'
  const doc = Object.assign(new EventTarget(), { visibilityState: visible })
  let time = 1_000_000
  const stop = startPwa({
    register,
    showUpdatePrompt,
    doc,
    now: () => time,
    ...overrides,
  })
  const registration = {
    installing: null as ServiceWorker | null,
    update: vi.fn(() => Promise.resolve()),
  }
  return {
    register,
    options: () => options,
    updateSW,
    showUpdatePrompt,
    registration,
    registered: () =>
      options.onRegisteredSW?.('/sw.js', registration as unknown as ServiceWorkerRegistration),
    advance: (ms: number) => {
      time += ms
    },
    show: (state: DocumentVisibilityState) => {
      Object.assign(doc, { visibilityState: state })
      doc.dispatchEvent(new Event('visibilitychange'))
    },
    stop,
  }
}

beforeEach(() => {
  vi.useFakeTimers()
  vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true)
})

afterEach(() => {
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('startPwa', () => {
  it('registers without forcing it ahead of the window load event', () => {
    const { register } = setup()
    expect(register).toHaveBeenCalledWith(expect.objectContaining({ immediate: false }))
  })

  it('shows the update prompt once, however many times a refresh is needed', () => {
    const { options, showUpdatePrompt } = setup()
    options().onNeedRefresh?.()
    options().onNeedRefresh?.()
    expect(showUpdatePrompt).toHaveBeenCalledTimes(1)
  })

  it('prompts again after the person dismisses the prompt (a later deploy, same tab)', () => {
    const { options, showUpdatePrompt } = setup()
    options().onNeedRefresh?.()
    showUpdatePrompt.mock.calls[0]?.[1]() // dismissed
    options().onNeedRefresh?.() // a newer waiting worker
    expect(showUpdatePrompt).toHaveBeenCalledTimes(2)
    options().onNeedRefresh?.() // second prompt is still open: no duplicate
    expect(showUpdatePrompt).toHaveBeenCalledTimes(2)
  })

  it('applies the update only when Reload is chosen', () => {
    const { options, showUpdatePrompt, updateSW } = setup()
    options().onNeedRefresh?.()
    expect(updateSW).not.toHaveBeenCalled()
    showUpdatePrompt.mock.calls[0]?.[0]()
    expect(updateSW).toHaveBeenCalledExactlyOnceWith(true)
  })

  it('stays quiet when the app is ready for offline use or registration fails', () => {
    const { options, showUpdatePrompt } = setup()
    expect(() => {
      options().onOfflineReady?.()
      options().onRegisterError?.(new Error('nope'))
    }).not.toThrow()
    expect(showUpdatePrompt).not.toHaveBeenCalled()
  })

  it('checks for a new version every hour', () => {
    const { registered, registration } = setup()
    registered()
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS - 1)
    expect(registration.update).not.toHaveBeenCalled()
    vi.advanceTimersByTime(1)
    expect(registration.update).toHaveBeenCalledTimes(1)
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    expect(registration.update).toHaveBeenCalledTimes(2)
  })

  it('checks when the tab becomes visible, at most once per gap', () => {
    const { registered, registration, advance, show } = setup()
    registered()
    show('visible') // right after registering: too soon
    expect(registration.update).not.toHaveBeenCalled()
    advance(VISIBILITY_CHECK_MIN_GAP_MS)
    show('visible')
    expect(registration.update).toHaveBeenCalledTimes(1)
    show('visible') // throttled
    show('visible')
    expect(registration.update).toHaveBeenCalledTimes(1)
    advance(VISIBILITY_CHECK_MIN_GAP_MS)
    show('visible')
    expect(registration.update).toHaveBeenCalledTimes(2)
  })

  it('ignores the tab being hidden', () => {
    const { registered, registration, advance, show } = setup()
    registered()
    advance(VISIBILITY_CHECK_MIN_GAP_MS * 2)
    show('hidden')
    expect(registration.update).not.toHaveBeenCalled()
  })

  it('does not check while offline or while a worker is installing', () => {
    const { registered, registration } = setup()
    registered()
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false)
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    expect(registration.update).not.toHaveBeenCalled()
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(true)
    registration.installing = {} as ServiceWorker
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    expect(registration.update).not.toHaveBeenCalled()
  })

  it('swallows a failed update check', async () => {
    const { registered, registration } = setup()
    registration.update.mockRejectedValue(new Error('offline'))
    registered()
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS)
    await Promise.resolve()
    expect(registration.update).toHaveBeenCalledTimes(1)
  })

  it('does nothing without a registration', () => {
    const { options } = setup()
    expect(() => options().onRegisteredSW?.('/sw.js', undefined)).not.toThrow()
  })

  it('stops checking when stopped', () => {
    const { registered, registration, stop, advance, show } = setup()
    registered()
    stop()
    vi.advanceTimersByTime(UPDATE_CHECK_INTERVAL_MS * 2)
    advance(VISIBILITY_CHECK_MIN_GAP_MS * 2)
    show('visible')
    expect(registration.update).not.toHaveBeenCalled()
  })
})
