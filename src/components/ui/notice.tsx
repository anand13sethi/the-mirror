import type * as React from 'react'
import { cn } from '@/lib/utils'

/** Soft indigo callout (wireframe `.notice`). */
function Notice({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      role="note"
      data-slot="notice"
      className={cn(
        'rounded-lg bg-notice px-[14px] py-3 text-[12px] text-notice-foreground',
        className,
      )}
      {...props}
    />
  )
}

export { Notice }
