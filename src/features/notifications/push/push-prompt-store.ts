// What the Home card remembers on this device, per person: whether they dismissed it, and whether it
// has already come back once (after their first check-in). Nothing else, and nothing sensitive.
const key = (userId: string) => `themirror.push-prompt.${userId}`

export type PushPromptState = {
  dismissed: boolean
  /** The card was shown again after a dismissal. It does that once. */
  reoffered: boolean
}

/** Sent on `window` when the card should be offered once more (see `offerPushPrompt`). */
export const PUSH_PROMPT_OFFER_EVENT = 'themirror:push-prompt-offer'

export function readPushPromptState(userId: string): PushPromptState {
  try {
    const stored = window.localStorage.getItem(key(userId))
    const parsed: unknown = stored === null ? null : JSON.parse(stored)
    if (typeof parsed === 'object' && parsed !== null) {
      const { dismissed, reoffered } = parsed as Record<string, unknown>
      return { dismissed: dismissed === true, reoffered: reoffered === true }
    }
  } catch {
    // Storage can be blocked, or hold something unreadable: the card then simply shows.
  }
  return { dismissed: false, reoffered: false }
}

function write(userId: string, state: PushPromptState) {
  try {
    window.localStorage.setItem(key(userId), JSON.stringify(state))
  } catch {
    // Nothing else to do: the card shows again on the next visit.
  }
}

/** "Not now": hide the card on this device. */
export function dismissPushPrompt(userId: string) {
  write(userId, { ...readPushPromptState(userId), dismissed: true })
}

/**
 * Brings back a dismissed card, once. Returns whether it did: a card that was never dismissed is
 * already showing, and one that has already come back is not brought back again.
 */
export function reofferPushPrompt(userId: string): boolean {
  const state = readPushPromptState(userId)
  if (!state.dismissed || state.reoffered) return false
  write(userId, { dismissed: false, reoffered: true })
  return true
}

/**
 * Call right after a daily check-in is saved: a person who said "not now" to phone notifications is
 * asked once more, when the app has just shown them why it matters. The card on Home does the rest.
 */
export function offerPushPrompt() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(PUSH_PROMPT_OFFER_EVENT))
}
