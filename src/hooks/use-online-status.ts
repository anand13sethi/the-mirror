import { useSyncExternalStore } from 'react'

function subscribe(onChange: () => void) {
  window.addEventListener('online', onChange)
  window.addEventListener('offline', onChange)
  return () => {
    window.removeEventListener('online', onChange)
    window.removeEventListener('offline', onChange)
  }
}

/**
 * Whether the browser thinks it is online. `navigator.onLine` is only a hint: it can say `true`
 * on a captive portal or a dead Wi-Fi connection, so treat "offline" as certain and "online" as
 * "probably". Rendered on the server (never, in this SPA) it assumes online.
 */
export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => navigator.onLine,
    () => true,
  )
}
