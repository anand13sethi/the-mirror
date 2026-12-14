// Shared by vite.config.ts (Node, build time) and its unit test. Keep it dependency-free.

/**
 * Navigations the service worker must NOT answer with the precached app shell. Workbox matches
 * each pattern against `pathname + search`, so patterns must not trip over query strings
 * (`/login?next=%2Fu%2Fjane.doe`, `/login?verified=1&code=abc.def`).
 *
 * - `/assets/...`: a missing hashed chunk must fail, not "load" HTML as JavaScript.
 * - A path (no `?` before the extension) that ends in a well-known static-file extension, with an
 *   optional query string: `/robots.txt`, `/sw.js`, `/manifest.webmanifest`, `/pwa-192x192.png`.
 *
 * An explicit extension list, instead of "anything with a dot", means a future dotted app route
 * such as `/u/jane.doe` is served the shell (and works offline). A route whose last segment ends in
 * one of these extensions would be sent to the network; avoid that when designing routes.
 */
export const NAVIGATION_FALLBACK_DENYLIST: RegExp[] = [
  /^\/assets\//,
  /^[^?#]*\.(?:js|css|map|json|txt|xml|webmanifest|png|svg|ico|woff2?)(?:\?.*)?$/i,
]

/** Whether the service worker would answer this navigation with the app shell. */
export function servesAppShell(pathAndSearch: string): boolean {
  return !NAVIGATION_FALLBACK_DENYLIST.some((pattern) => pattern.test(pathAndSearch))
}
