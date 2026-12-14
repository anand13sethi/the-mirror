import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('supabase client', () => {
  it('is null when unconfigured, and getSupabase throws an unconfigured AppError', async () => {
    const { supabase, getSupabase } = await import('@/lib/supabase/client')
    const { isAppError } = await import('@/lib/errors')
    expect(supabase).toBeNull()

    let thrown: unknown
    try {
      getSupabase()
    } catch (error) {
      thrown = error
    }
    expect(isAppError(thrown)).toBe(true)
    expect(thrown).toMatchObject({ code: 'unconfigured' })
  })

  it('is created when the environment is valid', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_FAKE-not-a-real-key_0000')
    vi.resetModules()
    const { supabase, getSupabase } = await import('@/lib/supabase/client')
    expect(supabase).not.toBeNull()
    expect(getSupabase()).toBe(supabase)
  })

  it('is not created from a secret key', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_secret_FAKE-not-a-real-key_0000')
    vi.resetModules()
    const { supabase } = await import('@/lib/supabase/client')
    expect(supabase).toBeNull()
  })
})
