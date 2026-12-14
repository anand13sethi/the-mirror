import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import App from '@/app/App'

describe('App (temporary design preview)', () => {
  it('renders the heading', () => {
    render(<App />)
    expect(screen.getByRole('heading', { level: 1, name: 'The Mirror' })).toBeInTheDocument()
  })

  it('shows the loading, empty and error states', () => {
    render(<App />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong')
  })
})
