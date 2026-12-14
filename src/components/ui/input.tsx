import type * as React from 'react'
import { cn } from '@/lib/utils'

/**
 * Text input, styled after the wireframe's `.formrow input` (1px border, 10px radius, 11px
 * padding, white). The wireframe removes the focus outline; this one shows the ring colour.
 * Text is 16px on phones because iOS Safari zooms the page on focus into anything smaller.
 */
function Input({ className, type = 'text', ...props }: React.ComponentProps<'input'>) {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(
        'w-full rounded-md border border-input bg-card p-[11px] text-[16px] text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive sm:text-[15px]',
        className,
      )}
      {...props}
    />
  )
}

export { Input }
