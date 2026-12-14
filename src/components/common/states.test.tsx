import { fireEvent, render, screen } from '@testing-library/react'
import { Inbox } from 'lucide-react'
import { describe, expect, it, vi } from 'vitest'
import { EmptyState } from '@/components/common/EmptyState'
import { ErrorState } from '@/components/common/ErrorState'
import { LoadingState } from '@/components/common/LoadingState'

describe('LoadingState', () => {
  it('is a status region with an accessible label', () => {
    render(<LoadingState label="Loading the feed" />)
    const status = screen.getByRole('status')
    expect(status).toHaveTextContent('Loading the feed')
  })

  it('defaults the label and renders the requested number of skeleton lines', () => {
    const { container } = render(<LoadingState lines={5} />)
    expect(screen.getByRole('status')).toHaveTextContent('Loading…')
    expect(container.querySelectorAll('[data-slot="skeleton"]')).toHaveLength(5)
  })
})

describe('EmptyState', () => {
  it('renders the title, description and action', () => {
    render(
      <EmptyState
        icon={Inbox}
        title="Nothing here yet"
        description="Post an update."
        action={<button>Add update</button>}
      />,
    )
    expect(screen.getByRole('heading', { name: 'Nothing here yet' })).toBeInTheDocument()
    expect(screen.getByText('Post an update.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Add update' })).toBeInTheDocument()
  })

  it('uses the requested heading level', () => {
    render(<EmptyState title="Empty" as="h2" />)
    expect(screen.getByRole('heading', { level: 2, name: 'Empty' })).toBeInTheDocument()
  })

  it('omits the optional parts', () => {
    render(<EmptyState title="Empty" />)
    expect(screen.getByRole('heading', { name: 'Empty' })).toBeInTheDocument()
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })
})

describe('ErrorState', () => {
  it('is an alert with a default title and the message', () => {
    render(<ErrorState message="The feed did not load." />)
    const alert = screen.getByRole('alert')
    expect(alert).toHaveTextContent('Something went wrong')
    expect(alert).toHaveTextContent('The feed did not load.')
    expect(screen.queryByRole('button')).not.toBeInTheDocument()
  })

  it('uses the requested heading level', () => {
    render(<ErrorState as="h1" />)
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Something went wrong')
  })

  it('calls onRetry when the retry button is clicked', () => {
    const onRetry = vi.fn()
    render(<ErrorState title="Nope" onRetry={onRetry} retryLabel="Again" />)
    fireEvent.click(screen.getByRole('button', { name: 'Again' }))
    expect(onRetry).toHaveBeenCalledTimes(1)
  })
})
