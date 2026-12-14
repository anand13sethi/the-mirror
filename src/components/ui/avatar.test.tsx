import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { Avatar } from '@/components/ui/avatar'
import { getAvatarTone } from '@/lib/avatar'

describe('Avatar', () => {
  it('shows initials and is labelled with the name', () => {
    render(<Avatar name="Member A" />)
    const avatar = screen.getByRole('img', { name: 'Member A' })
    expect(avatar).toHaveTextContent('MA')
  })

  it('keeps the same colour for the same name and honours an explicit tone', () => {
    render(
      <>
        <Avatar name="Member B" />
        <Avatar name="Member B" tone="peach" />
      </>,
    )
    const [derived, forced] = screen.getAllByRole('img')
    expect(derived).toHaveClass(`bg-avatar-${getAvatarTone('Member B')}`)
    expect(forced).toHaveClass('bg-avatar-peach')
  })
})
