import { cva, type VariantProps } from 'class-variance-authority'
import { Avatar as AvatarPrimitive } from 'radix-ui'
import type * as React from 'react'
import { getAvatarTone, getInitials, type AvatarTone } from '@/lib/avatar'
import { cn } from '@/lib/utils'

// Static class names so Tailwind can see them.
const toneClasses: Record<AvatarTone, string> = {
  moss: 'bg-avatar-moss text-avatar-moss-foreground',
  clay: 'bg-avatar-clay text-avatar-clay-foreground',
  blue: 'bg-avatar-blue text-avatar-blue-foreground',
  brass: 'bg-avatar-brass text-avatar-brass-foreground',
}

const avatarVariants = cva(
  'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-semibold select-none',
  {
    variants: {
      size: {
        sm: 'size-8 text-[12px]',
        default: 'size-[38px] text-[13px]',
        lg: 'size-[72px] font-display text-[24px] font-medium',
      },
    },
    defaultVariants: { size: 'default' },
  },
)

type AvatarProps = Omit<React.ComponentProps<typeof AvatarPrimitive.Root>, 'children'> &
  VariantProps<typeof avatarVariants> & {
    /** Display name: gives the initials, the accessible label and the default colour. */
    name: string
    /** Optional photo; the initials show until it loads (or if it fails). */
    src?: string
    /** Override the colour derived from `name`. */
    tone?: AvatarTone
  }

function Avatar({ name, src, tone, size, className, ...props }: AvatarProps) {
  return (
    <AvatarPrimitive.Root
      role="img"
      aria-label={name}
      data-slot="avatar"
      className={cn(avatarVariants({ size }), toneClasses[tone ?? getAvatarTone(name)], className)}
      {...props}
    >
      {src && <AvatarPrimitive.Image src={src} alt="" className="size-full object-cover" />}
      <AvatarPrimitive.Fallback>{getInitials(name)}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}

export { Avatar }
