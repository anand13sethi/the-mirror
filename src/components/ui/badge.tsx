import { cva, type VariantProps } from 'class-variance-authority'
import type * as React from 'react'
import { cn } from '@/lib/utils'

// Quiet status pills. Meaning is always in the words too, never in the colour alone.
const badgeVariants = cva(
  'inline-flex items-center rounded-pill px-2.5 py-1 text-[12px]/none font-medium whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'bg-pill text-pill-foreground',
        success: 'bg-success-soft text-success',
        warning: 'bg-warning-soft text-warning',
        destructive: 'bg-destructive-soft text-destructive',
        // A small uppercase label: use sparingly.
        tag: 'bg-soft px-2.5 text-[11px] font-semibold tracking-[0.08em] text-accent-foreground uppercase',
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
