import { afterEach, describe, expect, it, vi } from 'vitest'

const registerSW = vi.hoisted(() => vi.fn())
const toast = vi.hoisted(() => vi.fn())
vi.mock('virtual:pwa-register', () => ({ registerSW }))
vi.mock('sonner', () => ({ toast }))

afterEach(() => {
  vi.unstubAllEnvs()
  vi.clearAllMocks()
})

async function flush() {
  await new Promise((resolve) => setTimeout(resolve, 0))
}

describe('registerPwa', () => {
  it('does nothing outside production builds (dev and tests)', async () => {
    expect(import.meta.env.PROD).toBe(false)
    const { registerPwa } = await import('@/app/pwa/register-pwa')
    registerPwa()
    await flush()
    expect(registerSW).not.toHaveBeenCalled()
  })

  it('registers the service worker in production builds, at once if the page has loaded', async () => {
    vi.stubEnv('PROD', true)
    expect(document.readyState).toBe('complete')
    const { registerPwa } = await import('@/app/pwa/register-pwa')
    registerPwa()
    await flush()
    expect(registerSW).toHaveBeenCalledWith(expect.objectContaining({ immediate: false }))
  })

  it('waits for the window load event while the page is still loading', async () => {
    vi.stubEnv('PROD', true)
    const state = vi.spyOn(document, 'readyState', 'get').mockReturnValue('loading')
    try {
      const { registerPwa } = await import('@/app/pwa/register-pwa')
      registerPwa()
      await flush()
      expect(registerSW).not.toHaveBeenCalled()
      window.dispatchEvent(new Event('load'))
      await flush()
      expect(registerSW).toHaveBeenCalledTimes(1)
      // A second load event (it fires once per page) would not register twice.
      window.dispatchEvent(new Event('load'))
      await flush()
      expect(registerSW).toHaveBeenCalledTimes(1)
    } finally {
      state.mockRestore()
    }
  })
})

describe('showUpdatePrompt', () => {
  it('shows one persistent toast with a Reload action and a close button', async () => {
    const { showUpdatePrompt } = await import('@/app/pwa/register-pwa')
    const reload = vi.fn()
    const onDismiss = vi.fn()
    showUpdatePrompt(reload, onDismiss)
    expect(toast).toHaveBeenCalledTimes(1)
    const [message, options] = toast.mock.calls[0] as [
      string,
      {
        id: string
        duration: number
        closeButton: boolean
        action: { label: string; onClick: () => void }
        onDismiss: () => void
      },
    ]
    expect(message).toBe('A new version is available')
    expect(options.id).toBe('pwa-update') // a fixed id: sonner never stacks a second copy
    expect(options.duration).toBe(Infinity)
    expect(options.closeButton).toBe(true)
    expect(options.action.label).toBe('Reload')
    options.action.onClick()
    expect(reload).toHaveBeenCalledTimes(1)
    expect(onDismiss).not.toHaveBeenCalled()
    options.onDismiss()
    expect(onDismiss).toHaveBeenCalledTimes(1)
  })
})
