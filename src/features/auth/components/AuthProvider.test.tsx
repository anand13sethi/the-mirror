import { QueryClient } from '@tanstack/react-query'
import { act, render, screen } from '@testing-library/react'
import { Profiler, StrictMode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { useAuth } from '@/features/auth'
import { PERSIST_STORAGE_KEY } from '@/lib/query/persist'
import { freshSignedUrl, rememberSignedUrl } from '@/lib/signed-url-cache'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

const counter = { renders: 0 }
function Probe() {
  const { status, user } = useAuth()
  return (
    <p data-testid="probe">
      {status}:{user?.displayName ?? '-'}
    </p>
  )
}

function setup(service: FakeAuthService, { strict = false } = {}) {
  const queryClient = new QueryClient()
  const clear = vi.spyOn(queryClient, 'clear')
  const tree = (
    <TestProviders service={service} queryClient={queryClient}>
      <Profiler id="probe" onRender={() => (counter.renders += 1)}>
        <Probe />
      </Profiler>
    </TestProviders>
  )
  const view = render(strict ? <StrictMode>{tree}</StrictMode> : tree)
  const probe = () => screen.getByTestId('probe').textContent
  return { ...view, queryClient, clear, probe }
}

const OTHER_USER = { id: 'user-2', email: 'other@example.test', displayName: 'Other Person' }

afterEach(() => {
  counter.renders = 0
  vi.restoreAllMocks()
})

describe('AuthProvider', () => {
  it('starts in loading, then INITIAL with no user means unauthenticated', async () => {
    const service = new FakeAuthService(null)
    const { probe } = setup(service)
    expect(probe()).toBe('loading:-')
    await act(async () => {})
    expect(probe()).toBe('unauthenticated:-')
  })

  it('INITIAL with a user means authenticated', async () => {
    const { probe } = setup(new FakeAuthService(TEST_USER))
    await act(async () => {})
    expect(probe()).toBe('authenticated:Test User')
  })

  it('stays in loading until the first event arrives', () => {
    const service = new FakeAuthService(null, false)
    const { probe } = setup(service)
    expect(probe()).toBe('loading:-')
    act(() => service.emit('INITIAL', TEST_USER))
    expect(probe()).toBe('authenticated:Test User')
  })

  it('follows SIGNED_IN and SIGNED_OUT', async () => {
    const service = new FakeAuthService(null)
    const { probe } = setup(service)
    await act(async () => {})
    act(() => service.emit('SIGNED_IN', TEST_USER))
    expect(probe()).toBe('authenticated:Test User')
    act(() => service.emit('SIGNED_OUT', null))
    expect(probe()).toBe('unauthenticated:-')
  })

  it('clears the query cache on sign-out (including expiry or another tab)', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { clear } = setup(service)
    await act(async () => {})
    expect(clear).not.toHaveBeenCalled()
    act(() => service.emit('SIGNED_OUT', null))
    expect(clear).toHaveBeenCalledTimes(1)
  })

  it('forgets the stored copy and the photo links on sign-out', () => {
    const service = new FakeAuthService(TEST_USER)
    const { probe } = setup(service)
    act(() => service.emit('INITIAL', TEST_USER))
    window.localStorage.setItem(PERSIST_STORAGE_KEY, '{"clientState":{}}')
    rememberSignedUrl(TEST_USER.id, 'a/b.webp', 'https://x/b', Date.now() + 3_600_000)

    act(() => service.emit('SIGNED_OUT', null))
    expect(probe()).toBe('unauthenticated:-')
    expect(window.localStorage.getItem(PERSIST_STORAGE_KEY)).toBeNull()
    expect(freshSignedUrl(TEST_USER.id, 'a/b.webp')).toBeNull()
  })

  it('forgets the stored copy when the device starts with nobody signed in', async () => {
    window.localStorage.setItem(PERSIST_STORAGE_KEY, '{"clientState":{}}')
    setup(new FakeAuthService(null))
    await act(async () => {})
    expect(window.localStorage.getItem(PERSIST_STORAGE_KEY)).toBeNull()
  })

  it('forgets the stored copy when a different person appears on the same device', () => {
    const service = new FakeAuthService(TEST_USER)
    setup(service)
    act(() => service.emit('INITIAL', TEST_USER))
    window.localStorage.setItem(PERSIST_STORAGE_KEY, '{"clientState":{}}')
    act(() => service.emit('SIGNED_IN', OTHER_USER))
    expect(window.localStorage.getItem(PERSIST_STORAGE_KEY)).toBeNull()
  })

  it('clears the query cache when a different user appears', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { clear, probe } = setup(service)
    await act(async () => {})
    act(() => service.emit('SIGNED_IN', OTHER_USER))
    expect(clear).toHaveBeenCalledTimes(1)
    expect(probe()).toBe('authenticated:Other Person')
  })

  it('does not clear the cache, or re-render, when the same user is re-announced', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { clear } = setup(service)
    await act(async () => {})
    const before = counter.renders
    // Supabase re-sends SIGNED_IN for the same user (for example when the tab regains focus),
    // and token refreshes must change nothing at all.
    act(() => service.emit('SIGNED_IN', { ...TEST_USER }))
    act(() => service.emit('USER_UPDATED', { ...TEST_USER }))
    expect(clear).not.toHaveBeenCalled()
    expect(counter.renders).toBe(before)
  })

  it('picks up profile changes for the same user without clearing the cache', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { clear, probe } = setup(service)
    await act(async () => {})
    act(() => service.emit('USER_UPDATED', { ...TEST_USER, displayName: 'Renamed' }))
    expect(probe()).toBe('authenticated:Renamed')
    expect(clear).not.toHaveBeenCalled()
  })

  it('unsubscribes on unmount and ignores late events', async () => {
    const service = new FakeAuthService(TEST_USER)
    const error = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { unmount } = setup(service)
    await act(async () => {})
    expect(service.listenerCount).toBe(1)
    unmount()
    expect(service.listenerCount).toBe(0)
    expect(service.unsubscribeCount).toBe(service.subscribeCount)
    act(() => service.emit('SIGNED_OUT', null))
    expect(error).not.toHaveBeenCalled()
  })

  it('survives StrictMode double mounting with exactly one live subscription', async () => {
    const service = new FakeAuthService(TEST_USER)
    const { probe, clear } = setup(service, { strict: true })
    await act(async () => {})
    expect(service.subscribeCount).toBe(2)
    expect(service.unsubscribeCount).toBe(1)
    expect(service.listenerCount).toBe(1)
    expect(probe()).toBe('authenticated:Test User')
    expect(clear).not.toHaveBeenCalled()
  })

  it('exposes pass-through actions and the configured flag', async () => {
    const service = new FakeAuthService(null)
    const captured: Array<ReturnType<typeof useAuth>> = []
    function Capture() {
      captured.push(useAuth())
      return null
    }
    const queryClient = new QueryClient()
    render(
      <TestProviders service={service} queryClient={queryClient} isConfigured={false}>
        <Capture />
      </TestProviders>,
    )
    await act(async () => {})
    const auth = captured.at(-1)
    expect(auth?.isConfigured).toBe(false)
    await auth?.signIn({ email: 'a@b.test', password: 'pw' })
    expect(service.signIn).toHaveBeenCalledWith({ email: 'a@b.test', password: 'pw' })
  })

  it('keeps the context value stable between unrelated renders', async () => {
    const service = new FakeAuthService(TEST_USER)
    const seen = new Set<unknown>()
    function Capture() {
      seen.add(useAuth())
      return null
    }
    const queryClient = new QueryClient()
    const { rerender } = render(
      <TestProviders service={service} queryClient={queryClient}>
        <Capture />
      </TestProviders>,
    )
    await act(async () => {})
    const count = seen.size
    rerender(
      <TestProviders service={service} queryClient={queryClient}>
        <Capture />
      </TestProviders>,
    )
    expect(seen.size).toBe(count)
  })
})

describe('useAuth', () => {
  it('throws a clear error outside the provider', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(() => render(<Probe />)).toThrow(/inside <AuthProvider>/)
  })
})
