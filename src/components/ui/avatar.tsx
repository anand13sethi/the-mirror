import { cva, type VariantProps } from 'class-variance-authority'
import { Avatar as AvatarPrimitive } from 'radix-ui'
import type * as React from 'react'
import { getAvatarTone, getInitials, type AvatarTone } from '@/lib/avatar'
import { cn } from '@/lib/utils'

// Static class names so Tailwind can see them.
const toneClasses: Record<AvatarTone, string> = {
  indigo: 'bg-avatar-indigo text-avatar-indigo-foreground',
  peach: 'bg-avatar-peach text-avatar-peach-foreground',
  green: 'bg-avatar-green text-avatar-green-foreground',
  purple: 'bg-avatar-purple text-avatar-purple-foreground',
}

const avatarVariants = cva(
  'relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full font-extrabold select-none',
  {
    variants: { size: { default: 'size-[34px] text-[12px]', lg: 'size-[58px] text-[18px]' } },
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
