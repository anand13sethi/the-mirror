import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SupabaseNotConfigured } from '@/components/common/SupabaseNotConfigured'
import { parseEnv, type EnvResult } from '@/config/env-validation'

const SECRET_KEY = 'sb_secret_FAKE-not-a-real-key_0000'

describe('SupabaseNotConfigured', () => {
  it('missing: names both variables and the setup doc', () => {
    render(<SupabaseNotConfigured result={parseEnv({})} />)
    expect(screen.getByRole('heading', { level: 1, name: /isn.t configured/i })).toBeInTheDocument()
    expect(screen.getByText('VITE_SUPABASE_URL')).toBeInTheDocument()
    expect(screen.getByText('VITE_SUPABASE_PUBLISHABLE_KEY')).toBeInTheDocument()
    expect(screen.getByText('docs/environment-setup.md')).toBeInTheDocument()
    expect(screen.queryByRole('alert')).not.toBeInTheDocument()
  })

  it('missing: names only the variable that is missing', () => {
    render(
      <SupabaseNotConfigured
        result={parseEnv({ VITE_SUPABASE_URL: 'https://example.supabase.co' })}
      />,
    )
    expect(screen.getByText('VITE_SUPABASE_PUBLISHABLE_KEY')).toBeInTheDocument()
    expect(screen.queryByText('VITE_SUPABASE_URL')).not.toBeInTheDocument()
  })

  it('invalid: says the value is unusable and explains the expected shape', () => {
    render(
      <SupabaseNotConfigured
        result={parseEnv({
          VITE_SUPABASE_URL: 'http://example.supabase.co',
          VITE_SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_FAKE-not-a-real-key_0000',
        })}
      />,
    )
    expect(screen.getByRole('heading', { level: 1, name: /looks wrong/i })).toBeInTheDocument()
    expect(screen.getByText('VITE_SUPABASE_URL')).toBeInTheDocument()
    expect(screen.getByText('sb_publishable_')).toBeInTheDocument()
    expect(screen.queryByText(/example\.supabase\.co/)).not.toBeInTheDocument()
  })

  it('secret: is stern, distinct, and never echoes the value', () => {
    const { container } = render(
      <SupabaseNotConfigured
        result={parseEnv({
          VITE_SUPABASE_URL: 'https://example.supabase.co',
          VITE_SUPABASE_PUBLISHABLE_KEY: SECRET_KEY,
        })}
      />,
    )
    expect(
      screen.getByRole('heading', { level: 1, name: /looks like a secret key/i }),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/publishable key instead/i)
    expect(screen.getByText('VITE_SUPABASE_PUBLISHABLE_KEY')).toBeInTheDocument()
    expect(container.textContent).not.toContain(SECRET_KEY)
    expect(container.textContent).not.toContain('FAKE-not-a-real-key')
  })

  it('renders nothing when configured', () => {
    const configured: EnvResult = {
      configured: true,
      supabaseUrl: 'https://example.supabase.co',
      supabasePublishableKey: 'sb_publishable_FAKE-not-a-real-key_0000',
    }
    const { container } = render(<SupabaseNotConfigured result={configured} />)
    expect(container).toBeEmptyDOMElement()
  })

  it('defaults to this build’s (unconfigured) environment', () => {
    render(<SupabaseNotConfigured />)
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument()
  })
})
