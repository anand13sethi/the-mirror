import type * as React from 'react'
import { cn } from '@/lib/utils'

/** Field label (wireframe `.formrow label`: 12px, bold). Bind it with `htmlFor`. */
function Label({ className, ...props }: React.ComponentProps<'label'>) {
  return <label data-slot="label" className={cn('text-[12px] font-bold', className)} {...props} />
}

export { Label }
