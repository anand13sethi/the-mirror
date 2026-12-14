import { cn } from '@/lib/utils'

/** Form-level error (for example a failed sign-in). Announced to screen readers when it appears. */
export function FormAlert({ message, className }: { message: string; className?: string }) {
  return (
    <div
      role="alert"
      className={cn(
        'rounded-lg bg-destructive-soft px-[14px] py-3 text-[12px] font-semibold text-destructive',
        className,
      )}
    >
      {message}
    </div>
  )
}
