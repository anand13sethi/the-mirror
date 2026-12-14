import type * as React from 'react'
import { cn } from '@/lib/utils'

/** Centred, width-capped page content with the wireframe's fluid side padding. */
export function PageContainer({ className, ...props }: React.ComponentProps<'div'>) {
  return (
    <div
      className={cn(
        'mx-auto max-w-(--content-max-width) px-[15px] pt-6 pb-[100px] sm:px-[clamp(18px,4vw,48px)] sm:pt-[34px]',
        className,
      )}
      {...props}
    />
  )
}
