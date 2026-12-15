import { useState } from 'react'

// "Hide on this device" is remembered on this device, per person. "Skip for now" is only for this visit.
const dismissKey = (userId: string) => `themirror.baseline-dismissed.${userId}`

function isDismissed(userId: string | null): boolean {
  if (userId === null) return false
  try {
    return window.localStorage.getItem(dismissKey(userId)) === '1'
  } catch {
    return false // storage can be blocked; the prompt then simply shows again
  }
}

function rememberDismissal(userId: string) {
  try {
    window.localStorage.setItem(dismissKey(userId), '1')
  } catch {
    // Nothing else to do: the prompt shows again on the next visit.
  }
}

/**
 * The one baseline entry point on the Progress screen, shared by the prompt and the Body card.
 * Only one "Add baseline" control shows at a time, and the one baseline form is open in one place:
 * the prompt while it shows, otherwise the Body card.
 */
export type BaselineEntry = {
  /** The prompt shows: no baseline yet, and not skipped or hidden. */
  promptShown: boolean
  /** The baseline form is open (in the prompt when it shows, otherwise in the Body card). */
  formOpen: boolean
  openForm: () => void
  closeForm: () => void
  /** Hides the prompt for this visit only. It returns on the next visit. */
  skip: () => void
  /** Hides the prompt on this device. */
  hide: () => void
}

export function useBaselineEntry(userId: string | null, hasBaseline: boolean): BaselineEntry {
  const [skipped, setSkipped] = useState(false)
  const [dismissed, setDismissed] = useState(() => isDismissed(userId))
  const [open, setOpen] = useState(false)

  return {
    promptShown: userId !== null && !hasBaseline && !skipped && !dismissed,
    // Once a baseline is saved the form has nothing left to do, so it is never shown again.
    formOpen: open && !hasBaseline,
    openForm: () => setOpen(true),
    closeForm: () => setOpen(false),
    skip: () => {
      setSkipped(true)
      setOpen(false)
    },
    hide: () => {
      if (userId !== null) rememberDismissal(userId)
      setDismissed(true)
      setOpen(false)
    },
  }
}
