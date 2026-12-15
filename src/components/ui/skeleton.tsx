import type * as React from 'react'
import { cn } from '@/lib/utils'

/** A still placeholder block. It does not pulse: there are no looping animations in this app. */
function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn('rounded-lg bg-soft', className)}
      {...props}
    />
  )
}

export { Skeleton }
