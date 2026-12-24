/* global self, URL */
// Web push for The Mirror: shows a notification that arrives while the app is closed, and opens the
// app when it is tapped. Loaded into the generated service worker by vite.config.ts (Workbox
// importScripts), so it sits next to the precached app shell. It holds no secrets and no app code.

const DEFAULT_PATH = '/home'

// The payload is small and generic (see supabase/functions/send-push/message.ts). Anything that is not
// what we expect falls back to the app's name, so a malformed push still shows something harmless.
function payloadOf(message) {
  try {
    const parsed = message ? message.json() : {}
    return parsed && typeof parsed === 'object' ? parsed : {}
  } catch {
    return {}
  }
}

// Only a page inside this app is accepted. The value is resolved against the app's own origin, so
// "//host" and "/\host" (which browsers read as another site) fall back to the default.
function safePath(value) {
  if (typeof value !== 'string') return DEFAULT_PATH
  try {
    const url = new URL(value, self.location.origin)
    return url.origin === self.location.origin ? url.pathname + url.search + url.hash : DEFAULT_PATH
  } catch {
    return DEFAULT_PATH
  }
}

self.addEventListener('push', (event) => {
  const data = payloadOf(event.data)
  const options = {
    body: typeof data.body === 'string' ? data.body : '',
    icon: '/pwa-192x192.png',
    badge: '/pwa-192x192.png',
    // A tag replaces an earlier notification with the same tag, so repeat pushes about one post leave
    // one line on the lock screen. It does not buzz again (no renotify).
    tag: typeof data.tag === 'string' ? data.tag : undefined,
    data: { url: safePath(data.url) },
  }
  const title = typeof data.title === 'string' ? data.title : 'The Mirror'
  event.waitUntil(self.registration.showNotification(title, options))
})

// Tapping the notification opens the page it is about. An open app window is focused and told to go
// there with a message, which the app handles with its router: navigating the window itself would
// reload it and could lose an unsaved draft. With no open window, a new one opens at the page.
self.addEventListener('notificationclick', (event) => {
  event.notification.close()
  const url = safePath(event.notification.data && event.notification.data.url)
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true })
      for (const client of windows) {
        if ('focus' in client) {
          await client.focus()
          client.postMessage({ type: 'mirror:navigate', url })
          return
        }
      }
      await self.clients.openWindow(url)
    })(),
  )
})
