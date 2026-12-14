import { Loader2 } from 'lucide-react'
import type { ComponentProps } from 'react'
import { Button } from '@/components/ui/button'

type SubmitButtonProps = ComponentProps<typeof Button> & {
  pending: boolean
  /** Replaces the label while pending, e.g. "Signing in…". */
  pendingLabel: string
}

/** Submit button that disables itself and shows a spinner and a new label while pending. */
export function SubmitButton({
  pending,
  pendingLabel,
  children,
  disabled,
  ...props
}: SubmitButtonProps) {
  return (
    <Button type="submit" {...props} disabled={pending || disabled}>
      {pending ? (
        <>
          <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" />
          {pendingLabel}
        </>
      ) : (
        children
      )}
    </Button>
  )
}
