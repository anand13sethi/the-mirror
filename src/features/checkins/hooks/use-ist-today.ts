import { useSyncExternalStore } from 'react'
import { isCheckinOpen, istDay, msUntilNextIstBoundary } from '../ist'

// One shared clock for every component that shows "today": it wakes at the next IST boundary (23:55,
// when the check-in closes, and midnight, when the day changes) and whenever the app becomes visible
// again, because a timer in a suspended phone app can run late or never.
const listeners = new Set<() => void>()
let timer: ReturnType<typeof setTimeout> | undefined

function wake() {
  for (const listener of listeners) listener()
}

function schedule() {
  clearTimeout(timer)
  // A few milliseconds past the boundary, so the clock has certainly crossed it.
  timer = setTimeout(() => {
    wake()
    schedule()
  }, msUntilNextIstBoundary() + 50)
}

function onVisible() {
  if (document.visibilityState === 'visible') {
    wake()
    schedule()
  }
}

function subscribe(listener: () => void) {
  if (listeners.size === 0) {
    document.addEventListener('visibilitychange', onVisible)
    schedule()
  }
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
    if (listeners.size === 0) {
      document.removeEventListener('visibilitychange', onVisible)
      clearTimeout(timer)
    }
  }
}

/**
 * Today's IST day, `YYYY-MM-DD`. An app left open overnight moves to the new day by itself: the
 * value is worked out again at midnight IST and whenever the app becomes visible.
 */
export function useIstToday(): string {
  return useSyncExternalStore(subscribe, () => istDay())
}

/** Whether today's check-in can still be saved. Turns false at 23:55 IST and true again at midnight. */
export function useCheckinOpen(): boolean {
  return useSyncExternalStore(subscribe, () => isCheckinOpen())
}
