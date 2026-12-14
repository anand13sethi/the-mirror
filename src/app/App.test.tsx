import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@/app/App'

describe('App', () => {
  it('boots the router and lands on the home page', async () => {
    render(<App />)
    expect(await screen.findByRole('heading', { level: 1, name: /^Good / })).toBeInTheDocument()
    expect(window.location.pathname).toBe('/home')
  })
})
