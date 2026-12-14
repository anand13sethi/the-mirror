import { useId, type ComponentProps, type ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

type FormFieldProps = Omit<ComponentProps<typeof Input>, 'id'> & {
  label: string
  /** Validation message. Linked to the input with aria-describedby and aria-invalid. */
  error?: string
  /** Helper text shown under the input. */
  hint?: ReactNode
}

/** A labelled input with optional hint and error, wired up for assistive technology. */
export function FormField({ label, error, hint, className, ...inputProps }: FormFieldProps) {
  const id = useId()
  const hintId = `${id}-hint`
  const errorId = `${id}-error`
  const describedBy = [hint ? hintId : null, error ? errorId : null].filter(Boolean).join(' ')

  return (
    <div className={cn('grid gap-1.5', className)}>
      <Label htmlFor={id}>{label}</Label>
      <Input
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={describedBy || undefined}
        {...inputProps}
      />
      {hint && (
        <p id={hintId} className="text-[11px] text-muted-foreground">
          {hint}
        </p>
      )}
      {error && (
        <p id={errorId} className="text-[12px] font-semibold text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}
