import { afterEach, describe, expect, it, vi } from 'vitest'

afterEach(() => {
  vi.unstubAllEnvs()
  vi.resetModules()
})

describe('the env singleton', () => {
  it('is unconfigured in the test environment', async () => {
    const { env, isSupabaseConfigured } = await import('@/config/env')
    expect(env).toMatchObject({ configured: false, reason: 'missing' })
    expect(isSupabaseConfigured).toBe(false)
  })

  it('reads import.meta.env', async () => {
    vi.stubEnv('VITE_SUPABASE_URL', 'https://example.supabase.co')
    vi.stubEnv('VITE_SUPABASE_PUBLISHABLE_KEY', 'sb_publishable_FAKE-not-a-real-key_0000')
    vi.resetModules()
    const { env, isSupabaseConfigured } = await import('@/config/env')
    expect(env).toMatchObject({ configured: true, supabaseUrl: 'https://example.supabase.co' })
    expect(isSupabaseConfigured).toBe(true)
  })
})
