import type * as React from 'react'
import { cn } from '@/lib/utils'

function Skeleton({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn('rounded-lg bg-border motion-safe:animate-pulse', className)}
      {...props}
    />
  )
}

export { Skeleton }
