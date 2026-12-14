import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '@/lib/utils'

// `tag` is the uppercase indigo label (wireframe `.tag`); the rest are the status pills (`.pill`).
const badgeVariants = cva(
  'inline-flex items-center rounded-full px-[9px] py-[5px] text-[10px] font-bold whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-pill text-pill-foreground',
        success: 'bg-success-soft text-success',
        warning: 'bg-warning-soft text-warning',
        destructive: 'bg-destructive-soft text-destructive',
        tag: 'rounded-sm bg-accent px-2 font-extrabold tracking-[0.06em] text-accent-foreground uppercase',
      },
    },
    defaultVariants: { variant: 'neutral' },
  },
)

function Badge({
  className,
  variant,
  ...props
}: React.ComponentProps<'span'> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />
}

export { Badge, badgeVariants }
