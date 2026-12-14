import { render, screen, within } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { BottomNav } from '@/components/navigation/BottomNav'
import { NAV_ITEMS } from '@/components/navigation/nav-items'
import { Sidebar } from '@/components/navigation/Sidebar'

describe('navigation', () => {
  it('renders every nav item in both Sidebar and BottomNav, from the same list', () => {
    render(
      <MemoryRouter>
        <Sidebar />
        <BottomNav />
      </MemoryRouter>,
    )
    const sidebar = within(screen.getByRole('navigation', { name: 'Primary' }))
    const bottom = within(screen.getByRole('navigation', { name: 'Primary (mobile)' }))
    expect(NAV_ITEMS).toHaveLength(4)
    for (const { to, label, shortLabel } of NAV_ITEMS) {
      expect(sidebar.getByRole('link', { name: label })).toHaveAttribute('href', to)
      expect(bottom.getByRole('link', { name: shortLabel ?? label })).toHaveAttribute('href', to)
    }
    expect(sidebar.getAllByRole('link')).toHaveLength(NAV_ITEMS.length)
    expect(bottom.getAllByRole('link')).toHaveLength(NAV_ITEMS.length)
  })

  it('does not hardcode a group name', () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/inner circle/i)).not.toBeInTheDocument()
  })
})
