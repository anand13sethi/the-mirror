import type * as React from 'react'
import { cn } from '@/lib/utils'

/** A quiet callout: tonal background, no border, plain words. */
function Notice({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      role="note"
      data-slot="notice"
      className={cn(
        'rounded-lg bg-notice px-4 py-3 text-[13px]/[1.45] text-notice-foreground',
        className,
      )}
      {...props}
    />
  )
}

export { Notice }
