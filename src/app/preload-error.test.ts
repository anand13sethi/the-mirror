import { afterEach, describe, expect, it, vi } from 'vitest'
import { installPreloadErrorHandler } from '@/app/preload-error'

type Storage = { getItem: (k: string) => string | null; setItem: (k: string, v: string) => void }

const cleanups: Array<() => void> = []

function setup(getStorage: () => Storage | undefined, time = { now: 1_000_000 }) {
  const reload = vi.fn()
  cleanups.push(installPreloadErrorHandler({ getStorage, reload, now: () => time.now }))
  const fire = () => {
    const event = new Event('vite:preloadError', { cancelable: true })
    window.dispatchEvent(event)
    return event
  }
  return { reload, fire, time }
}

function memoryStorage(): Storage {
  const store = new Map<string, string>()
  return {
    getItem: (k) => store.get(k) ?? null,
    setItem: (k, v) => void store.set(k, v),
  }
}

describe('installPreloadErrorHandler', () => {
  afterEach(() => {
    cleanups.splice(0).forEach((cleanup) => cleanup())
    vi.restoreAllMocks()
  })

  it('reloads once, and not again within the guard interval', () => {
    const storage = memoryStorage()
    const { reload, fire, time } = setup(() => storage)

    expect(fire().defaultPrevented).toBe(true)
    expect(reload).toHaveBeenCalledTimes(1)

    time.now += 5_000
    expect(fire().defaultPrevented).toBe(false)
    expect(reload).toHaveBeenCalledTimes(1)

    time.now += 6_000
    fire()
    expect(reload).toHaveBeenCalledTimes(2)
  })

  it('does not reload or swallow the error when storage is unavailable', () => {
    const { reload, fire } = setup(() => undefined)
    expect(fire().defaultPrevented).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload or swallow the error when reading storage throws', () => {
    const { reload, fire } = setup(() => {
      throw new DOMException('Access denied', 'SecurityError')
    })
    expect(fire().defaultPrevented).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload or swallow the error when getItem throws', () => {
    const { reload, fire } = setup(() => ({
      getItem: () => {
        throw new Error('blocked')
      },
      setItem: () => undefined,
    }))
    expect(fire().defaultPrevented).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })

  it('does not reload or swallow the error when setItem throws', () => {
    const { reload, fire } = setup(() => ({
      getItem: () => null,
      setItem: () => {
        throw new DOMException('Quota exceeded', 'QuotaExceededError')
      },
    }))
    expect(fire().defaultPrevented).toBe(false)
    expect(reload).not.toHaveBeenCalled()
  })
})
