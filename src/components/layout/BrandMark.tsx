import { cn } from '@/lib/utils'

/** The brand mark. `logo.svg` has light strokes, so it always sits on the dark sidebar colour. */
export function BrandMark({ className }: { className?: string }) {
  return (
    <img
      src="/logo.svg"
      alt=""
      width={34}
      height={34}
      className={cn('size-[34px] shrink-0 rounded-[11px] bg-sidebar', className)}
    />
  )
}
