import { useLayoutEffect, useRef } from 'react'

// Safari does not focus a button when it is clicked, so at the moment a dialog opens the focused
// element can be the page body. The last thing pressed is remembered instead, as a fallback.
let lastPressed: HTMLElement | null = null
if (typeof document !== 'undefined') {
  document.addEventListener(
    'pointerdown',
    (event) => {
      const target = event.target instanceof Element ? event.target : null
      lastPressed = target?.closest<HTMLElement>('button, a[href], [tabindex]') ?? null
    },
    { capture: true },
  )
}

/**
 * Returns focus to whatever opened a dialog. Radix only does this for a dialog that has a
 * `Trigger`; ours open from ordinary buttons (state, not a trigger), so without this focus would
 * fall to the page body when the dialog closes. Pass the result to `onCloseAutoFocus`.
 */
export function useReturnFocus(open: boolean) {
  const opener = useRef<HTMLElement | null>(null)
  // A layout effect runs before Radix moves focus into the dialog, so this is still the opener.
  useLayoutEffect(() => {
    if (open) {
      const focused = document.activeElement
      opener.current =
        focused instanceof HTMLElement && focused !== document.body ? focused : lastPressed
    }
  }, [open])
  return (event: Event) => {
    event.preventDefault()
    opener.current?.focus()
  }
}
