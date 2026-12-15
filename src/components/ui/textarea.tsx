import type * as React from 'react'
import { cn } from '@/lib/utils'

/** Multi-line text input, styled like `Input`. */
function Textarea({ className, ...props }: React.ComponentProps<'textarea'>) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'w-full resize-y rounded-md border border-input bg-surface px-3.5 py-3 text-[16px] text-foreground transition-colors outline-none placeholder:text-muted-foreground focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid disabled:cursor-not-allowed disabled:opacity-50 aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive sm:text-[15px]',
        className,
      )}
      {...props}
    />
  )
}

export { Textarea }
