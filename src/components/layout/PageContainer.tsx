import type * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * Centred, width-capped page content with the shared side padding. The bottom padding clears the
 * floating pill navigation below the desktop breakpoint.
 */
export function PageContainer({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'mx-auto max-w-(--content-max-width) px-(--gutter) pt-2 pb-[calc(var(--pill-nav-height)+var(--pill-nav-gap)+44px+env(safe-area-inset-bottom))] sm:pt-4 md:pb-20',
        className,
      )}
      {...props}
    />
  )
}
