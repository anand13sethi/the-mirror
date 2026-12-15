import type * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * Multi-line text input, styled like `Input` (1px border, 10px radius, 11px padding). Text is 16px
 * on phones because iOS Safari zooms the page on focus into anything smaller.
 */
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'w-full resize-y rounded-md border border-input bg-card p-[11px] text-[16px] text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive sm:text-[15px]',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
