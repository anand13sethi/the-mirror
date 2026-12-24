import { useState } from 'react'
import { Button } from '@/components/ui/button'

type ConfirmableActionProps = {
  /** The action, e.g. "Remove". Used in the button's accessible name. */
  label: string
  /** What the action is about, e.g. "Dana". Makes each button's name unique in a list. */
  name: string
  /** Shown while asking, e.g. "Remove Dana? They will lose access to the group." */
  prompt?: string
  /** `destructive` (the default) for removals; `neutral` for changes that only grant access. */
  tone?: 'destructive' | 'neutral'
  busy: boolean
  onConfirm: () => void
}

/** A consequential action: the first press asks, and only Confirm acts. */
export function ConfirmableAction({
  label,
  name,
  prompt,
  tone = 'destructive',
  busy,
  onConfirm,
}: ConfirmableActionProps) {
  const [confirming, setConfirming] = useState(false)
  if (!confirming) {
    return (
      <Button
        size="sm"
        variant="secondary"
        disabled={busy}
        aria-label={`${label} ${name}`}
        onClick={() => setConfirming(true)}
      >
        {label}
      </Button>
    )
  }
  return (
    <span className="flex min-w-0 basis-full flex-wrap items-center justify-end gap-2 sm:basis-auto">
      {prompt && <span className="subtitle w-full text-[12px] sm:w-auto">{prompt}</span>}
      <Button
        size="sm"
        variant={tone === 'destructive' ? 'destructive' : 'default'}
        disabled={busy}
        aria-label={`Confirm ${label.toLowerCase()} ${name}`}
        onClick={() => {
          setConfirming(false)
          onConfirm()
        }}
      >
        Confirm
      </Button>
      <Button size="sm" variant="ghost" onClick={() => setConfirming(false)}>
        Cancel
      </Button>
    </span>
  )
}
