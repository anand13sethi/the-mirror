const STORAGE_KEY = 'preload-error-reload-at'
const MIN_INTERVAL_MS = 10_000

type Options = {
  getStorage?: () => Pick<Storage, 'getItem' | 'setItem'> | undefined
  reload?: () => void
  now?: () => number
}

// Reading `window.sessionStorage` itself throws a SecurityError when storage is blocked.
function getSessionStorage() {
  try {
    return window.sessionStorage
  } catch {
    return undefined
  }
}

/**
 * After a new deploy, an open tab can request a lazy chunk whose hashed file no longer exists.
 * Vite reports that as `vite:preloadError`; reloading fetches the fresh index.html and chunks.
 * The timestamp in sessionStorage guarantees at most one reload per interval, so a chunk that is
 * genuinely broken can't cause a reload loop (the route error page is shown instead).
 *
 * If storage is unavailable or throws, we can't enforce that guarantee, so we neither reload nor
 * call preventDefault: the error reaches the route error page, which has a manual reload button.
 * Returns a function that removes the listener.
 */
export function installPreloadErrorHandler({
  getStorage = getSessionStorage,
  reload = () => window.location.reload(),
  now = Date.now,
}: Options = {}) {
  const onPreloadError = (event: Event) => {
    try {
      const storage = getStorage()
      if (!storage) return
      const last = Number(storage.getItem(STORAGE_KEY) ?? 0)
      if (now() - last < MIN_INTERVAL_MS) return
      storage.setItem(STORAGE_KEY, String(now()))
    } catch {
      return
    }
    event.preventDefault()
    reload()
  }
  window.addEventListener('vite:preloadError', onPreloadError)
  return () => window.removeEventListener('vite:preloadError', onPreloadError)
}
