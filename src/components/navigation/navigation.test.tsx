import { QueryClient } from '@tanstack/react-query'
import { render as renderUi, screen, within } from '@testing-library/react'
import type { ReactElement } from 'react'
import { MemoryRouter } from 'react-router'
import { describe, expect, it } from 'vitest'
import { BottomNav } from '@/components/navigation/BottomNav'
import { ADMIN_NAV_ITEMS, NAV_ITEMS } from '@/components/navigation/nav-items'
import { Sidebar } from '@/components/navigation/Sidebar'
import type { Access } from '@/features/access'
import { ADMIN, fakeAccessService, MEMBER } from '@/test/fake-access-service'
import { FakeAuthService, TEST_USER } from '@/test/fake-auth-service'
import { TestProviders } from '@/test/TestProviders'

/** Renders inside the providers the navigation reads the person's role from. */
function render(ui: ReactElement, access: Access = MEMBER) {
  return renderUi(
    <TestProviders
      service={new FakeAuthService(TEST_USER)}
      queryClient={new QueryClient()}
      accessService={fakeAccessService(access)}
    >
      {ui}
    </TestProviders>,
  )
}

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
    expect(NAV_ITEMS.map(({ label }) => label)).toEqual(['Home', 'Progress', 'Update', 'Profile'])
    expect(NAV_ITEMS.map(({ to }) => to)).toEqual(['/home', '/progress', '/update', '/profile'])
    for (const { to, label } of NAV_ITEMS) {
      expect(sidebar.getByRole('link', { name: label })).toHaveAttribute('href', to)
      expect(bottom.getByRole('link', { name: label })).toHaveAttribute('href', to)
    }
    expect(sidebar.getAllByRole('link')).toHaveLength(NAV_ITEMS.length)
    expect(bottom.getAllByRole('link')).toHaveLength(NAV_ITEMS.length)
  })

  it('has no Group or Ghost entry in either surface, and Update is in both', () => {
    render(
      <MemoryRouter>
        <Sidebar />
        <BottomNav />
      </MemoryRouter>,
    )
    for (const nav of screen.getAllByRole('navigation')) {
      const links = within(nav)
      expect(links.getByRole('link', { name: 'Update' })).toHaveAttribute('href', '/update')
      expect(links.queryByRole('link', { name: /group/i })).not.toBeInTheDocument()
      expect(links.queryByRole('link', { name: /ghost/i })).not.toBeInTheDocument()
    }
    expect(document.querySelector('a[href="/group"]')).toBeNull()
    expect(document.querySelector('a[href="/ghost"]')).toBeNull()
    // The Ghost is not a space in the UI: the sidebar does not even mention it.
    expect(screen.queryByText(/ghost/i)).not.toBeInTheDocument()
  })

  it('marks the current page with aria-current and gives every item the same weight', () => {
    render(
      <MemoryRouter initialEntries={['/update']}>
        <BottomNav />
      </MemoryRouter>,
    )
    const bottom = within(screen.getByRole('navigation', { name: 'Primary (mobile)' }))
    expect(bottom.getByRole('link', { name: 'Update' })).toHaveAttribute('aria-current', 'page')
    expect(bottom.getByRole('link', { name: 'Home' })).not.toHaveAttribute('aria-current')
    // Update is an ordinary item: it shares the same classes as the others, not a special button.
    const classes = bottom.getAllByRole('link').map((link) => link.className.split(' ').sort())
    const common = classes[0]!.filter((name) => classes.every((list) => list.includes(name)))
    expect(common).toContain('min-h-11')
    expect(common).toContain('min-w-11')
  })

  it('does not hardcode a group name', () => {
    render(
      <MemoryRouter>
        <Sidebar />
      </MemoryRouter>,
    )
    expect(screen.queryByText(/inner circle/i)).not.toBeInTheDocument()
  })

  it('gives the Ghost Home, Members and Profile only, in both surfaces', async () => {
    render(
      <MemoryRouter>
        <Sidebar />
        <BottomNav />
      </MemoryRouter>,
      ADMIN,
    )
    expect(ADMIN_NAV_ITEMS.map(({ label }) => label)).toEqual(['Home', 'Members', 'Profile'])
    for (const name of ['Primary', 'Primary (mobile)']) {
      const nav = within(screen.getByRole('navigation', { name }))
      expect(await nav.findByRole('link', { name: 'Members' })).toHaveAttribute('href', '/ghost')
      expect(nav.getAllByRole('link').map((link) => link.getAttribute('href'))).toEqual([
        '/home',
        '/ghost',
        '/profile',
      ])
      expect(nav.queryByRole('link', { name: /update|progress/i })).not.toBeInTheDocument()
    }
  })

  it('marks Members as the current page on the Ghost console', async () => {
    render(
      <MemoryRouter initialEntries={['/ghost']}>
        <BottomNav />
      </MemoryRouter>,
      ADMIN,
    )
    expect(await screen.findByRole('link', { name: 'Members' })).toHaveAttribute(
      'aria-current',
      'page',
    )
  })
})
