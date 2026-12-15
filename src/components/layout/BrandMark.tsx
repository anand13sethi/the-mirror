import { cn } from '@/lib/utils'

/**
 * The reflection mark: two balanced mirrored arcs around a thin central line, round caps, one
 * stroke, no circle and no gradient. It draws in `currentColor`, so the same component is ink on
 * paper and pale paper on the dark sidebar. Decorative: the wordmark beside it carries the name.
 * `public/favicon.svg`, `public/logo.svg` and `public/pwa-icon.svg` hold the same three paths.
 */
export function BrandMark({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      className={cn('size-7 shrink-0', className)}
    >
      <path d="M8.5 4.5a5.5 5.5 0 0 0-5.5 5.5v4a5.5 5.5 0 0 0 5.5 5.5" />
      <path d="M15.5 4.5a5.5 5.5 0 0 1 5.5 5.5v4a5.5 5.5 0 0 1-5.5 5.5" />
      <path d="M12 5v14" />
    </svg>
  )
}

/** The mark with the serif wordmark, for the header and the sidebar. */
export function BrandLockup({
  className,
  markClassName,
}: {
  className?: string
  markClassName?: string
}) {
  return (
    <span className={cn('inline-flex items-center gap-2.5', className)}>
      <BrandMark className={markClassName} />
      <span className="font-display text-[21px]/none font-medium tracking-[-0.02em]">
        The Mirror
      </span>
    </span>
  )
}
