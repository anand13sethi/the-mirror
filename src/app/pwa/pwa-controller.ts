// Wires the service worker's lifecycle to the UI. The registration function and the notification
// are injected, so this is testable without the `virtual:pwa-register` module or a real worker.

/** The subset of the `registerSW` options (from `virtual:pwa-register`) that we use. */
export type RegisterOptions = {
  immediate?: boolean
  onNeedRefresh?: () => void
  onOfflineReady?: () => void
  onRegisteredSW?: (swUrl: string, registration: ServiceWorkerRegistration | undefined) => void
  onRegisterError?: (error: unknown) => void
}

/** `registerSW`: returns `updateSW(reloadPage)`, which activates the waiting worker. */
export type RegisterSW = (options: RegisterOptions) => (reloadPage?: boolean) => Promise<void>

export type PwaControllerOptions = {
  register: RegisterSW
  /**
   * Show the persistent "new version" prompt. `reload` applies the update. `onDismiss` must be
   * called if the person closes the prompt without reloading, so a later update can prompt again.
   */
  showUpdatePrompt: (reload: () => void, onDismiss: () => void) => void
  /** How often to look for a new version while the app stays open. */
  checkIntervalMs?: number
  /** Minimum gap between update checks triggered by the tab becoming visible again. */
  visibilityMinGapMs?: number
  now?: () => number
  doc?: Pick<Document, 'addEventListener' | 'removeEventListener' | 'visibilityState'>
  setIntervalFn?: typeof setInterval
  clearIntervalFn?: typeof clearInterval
}

export const UPDATE_CHECK_INTERVAL_MS = 60 * 60 * 1000
export const VISIBILITY_CHECK_MIN_GAP_MS = 5 * 60 * 1000

/**
 * Registers the service worker and keeps it fresh. Returns a function that stops the periodic
 * checks (used in tests).
 *
 * - A waiting worker triggers `showUpdatePrompt` once (repeated notifications while the prompt is
 *   open are ignored). Dismissing the prompt re-arms it, so a later deploy in the same tab can
 *   prompt again. Nothing is applied until the person taps Reload, which calls `updateSW(true)`
 *   (skip waiting, then reload).
 * - "Offline ready" is deliberately silent: it is not actionable, and a toast on the first visit
 *   would only be noise.
 * - Registration errors are ignored silently: the app works the same without a service worker.
 * - Update checks run hourly and when the tab becomes visible again (at most once per gap).
 */
export function startPwa({
  register,
  showUpdatePrompt,
  checkIntervalMs = UPDATE_CHECK_INTERVAL_MS,
  visibilityMinGapMs = VISIBILITY_CHECK_MIN_GAP_MS,
  now = Date.now,
  doc = document,
  setIntervalFn = setInterval,
  clearIntervalFn = clearInterval,
}: PwaControllerOptions): () => void {
  let promptShown = false
  let stop = () => {}

  const updateSW = register({
    // Workbox itself waits for the window `load` event unless the page has already loaded.
    immediate: false,
    onNeedRefresh() {
      if (promptShown) return
      promptShown = true
      showUpdatePrompt(
        () => {
          void updateSW(true)
        },
        () => {
          promptShown = false
        },
      )
    },
    onOfflineReady() {},
    onRegisterError() {},
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return
      let lastCheck = now()
      const check = () => {
        lastCheck = now()
        // Offline, or an install already in progress: nothing to learn from asking again.
        if (registration.installing || !navigator.onLine) return
        registration.update().catch(() => {})
      }
      const onVisible = () => {
        if (doc.visibilityState !== 'visible') return
        if (now() - lastCheck < visibilityMinGapMs) return
        check()
      }
      const timer = setIntervalFn(check, checkIntervalMs)
      doc.addEventListener('visibilitychange', onVisible)
      stop = () => {
        clearIntervalFn(timer)
        doc.removeEventListener('visibilitychange', onVisible)
      }
    },
  })

  return () => stop()
}
