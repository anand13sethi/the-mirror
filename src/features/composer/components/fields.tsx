import { ChevronDown } from 'lucide-react'
import type { ComponentProps, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type FieldProps = {
  id: string
  label: ReactNode
  hint?: string
  error?: string
  children: ReactNode
}

/** A label, its control, then the hint and the error, wired the way `FormField` wires them. */
export function Field({ id, label, hint, error, children }: FieldProps) {
  return (
    <div className="grid gap-2">
      <Label htmlFor={id}>{label}</Label>
      {children}
      <FieldNotes id={id} hint={hint} error={error} />
    </div>
  )
}

/** The hint and error lines that sit under a control. Ids match `describedBy`. */
export function FieldNotes({
  id,
  hint,
  error,
}: {
  id: string
  hint?: string | undefined
  error?: string | undefined
}) {
  return (
    <>
      {hint && (
        <p id={`${id}-hint`} className="text-[12px]/[1.5] text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={`${id}-error`} className="text-[13px] font-medium text-destructive">
          {error}
        </p>
      )}
    </>
  )
}

/** "(optional)", said quietly, inside a label. */
export function Optional() {
  return <span className="font-normal text-muted-foreground"> (optional)</span>
}

type SelectInputProps = ComponentProps<'select'> & { invalid: boolean }

/**
 * A native select (so phones show their own picker) dressed like `Input`, with the browser arrow
 * swapped for a quiet chevron. 16px on phones, as for every field, to stop iOS zooming on focus.
 */
export function SelectInput({ invalid, className, children, ...props }: SelectInputProps) {
  return (
    <div className="relative">
      <select
        aria-invalid={invalid ? true : undefined}
        className={cn(
          'min-h-11 w-full appearance-none rounded-md border border-input bg-surface py-3 pr-10 pl-3.5 text-[16px] text-foreground transition-colors outline-none focus-visible:border-ring focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-ring focus-visible:outline-solid aria-invalid:border-destructive aria-invalid:focus-visible:outline-destructive sm:text-[15px]',
          className,
        )}
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3.5 size-4 -translate-y-1/2 text-muted-foreground"
      />
    </div>
  )
}
