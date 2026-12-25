// Remembers, for this tab only, whose session came from a password-reset link, so a reload of the
// reset page keeps working. sessionStorage dies with the tab. It holds a user id, never a token.
const KEY = 'mirror.recovery-user'

export function readRecoveryMarker(): string | null {
  try {
    return window.sessionStorage.getItem(KEY)
  } catch {
    return null
  }
}

export function writeRecoveryMarker(userId: string | null): void {
  try {
    if (userId === null) window.sessionStorage.removeItem(KEY)
    else window.sessionStorage.setItem(KEY, userId)
  } catch {
    // Storage blocked: the marker lasts until the page reloads, which is safe (the form is hidden).
  }
}
