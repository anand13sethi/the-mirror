import type * as React from 'react'
import { cn } from '@/lib/utils'

/** Field label: 13px, medium weight, easy to read. Bind it with `htmlFor`. */
function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return <label data-slot="label" className={cn('text-[13px] font-medium', className)} {...props} />
}

export { Label }
