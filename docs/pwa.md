# PWA: installable app with an offline shell

> Docs index: [README](../README.md#docs-index). Related: [architecture](architecture.md), [deployment](deployment.md), [decisions](decisions.md#d-28-pwa-prompt-mode-updates-no-runtime-caching-precache-scope).

The Mirror is installable and its **app shell** works offline. That is all it does offline: every
piece of data comes from Supabase and is never cached (see [What is never cached](#what-is-never-cached)).
Built with `vite-plugin-pwa` (`generateSW`, which generates a Workbox service worker at build time). The
generated worker also imports one hand-written file, `public/push-sw.js`, for web push (see
[Push handlers](#push-handlers)). It adds no caching.

Where things live:

| What                                  | File                                                                                |
| ------------------------------------- | ----------------------------------------------------------------------------------- |
| Plugin, manifest and Workbox config   | `vite.config.ts` (`pwa()`)                                                          |
| Update prompt and update checks       | `src/app/pwa/` (`pwa-controller.ts` is pure and tested, `register-pwa.ts` wires it) |
| Online/offline state                  | `src/hooks/use-online-status.ts`, `src/components/common/OfflineBanner.tsx`         |
| Icons (committed)                     | `public/pwa-*.png`, `maskable-icon-*.png`, `apple-touch-icon-*.png`, `favicon.*`    |
| Icon source and generator config      | `public/pwa-icon.svg`, `pwa-assets.config.ts`                                       |
| Response headers for the worker files | `public/_headers`                                                                   |
| Build-output guard                    | `scripts/check-dist.mjs`                                                            |
| Push handlers (web push)              | `public/push-sw.js`, imported through `workbox.importScripts` in `vite.config.ts`   |

The service worker is **production only**. `registerPwa()` does nothing unless
`import.meta.env.PROD`, and the plugin's `devOptions.enabled` is `false`, so `npm run dev` never
registers a worker and there is no manifest link in dev. Use `npm run preview` or
`npm run preview:cf` to test it.

**When it registers.** After the window `load` event (at once if the page has already loaded):
`registerPwa()` waits for `load` before it even imports `virtual:pwa-register`, and the controller
passes `immediate: false`, which makes Workbox wait for `load` too. The worker's install, and with
it the whole offline precache download, therefore starts once the first screen is up and never
competes with the page's own scripts, fonts and first Supabase requests. The update toast is
unaffected: it only needs the worker to exist, and the hourly and on-focus update checks start from
`onRegisteredSW`, which now runs a little later.

## What is precached

Everything the shell needs, listed at build time (27 entries, about 960 KiB):

- `index.html`, all JS and CSS in `dist/assets/` (the entry, `vendor-supabase`, `forms`, and every
  lazy route chunk, so any route works offline), `logo.svg`, `favicon.*`, the icon PNGs
  and `manifest.webmanifest`. `pwa-icon.svg` (the icon generator's source art, not referenced by the
  manifest or `index.html`) is excluded with `globIgnores`.
- Inter variable font and Newsreader variable font (the serif for headings), **Latin and Latin Extended subsets only**. Both are in the precache so the app looks the same offline.
- Navigations are answered with the precached `/index.html`, then React Router renders the route.
  This is how deep links work offline. The exceptions are the denylist in
  `src/config/pwa-navigation.ts`: anything under `/assets/`, and paths ending in a known static-file
  extension (`js`, `css`, `map`, `json`, `txt`, `xml`, `webmanifest`, `png`, `svg`, `ico`, `woff`,
  `woff2`). Extensions in the query string do not count, and a future dotted route such as
  `/u/jane.doe` gets the shell. It is unit-tested.

`cleanupOutdatedCaches` removes old Workbox precache versions, and Workbox itself deletes entries
that a new release no longer lists, so old hashed chunks do not pile up.

### Fonts trade-off

Precaching every Inter subset (Cyrillic, Greek, Vietnamese, ...) would add about 70 kB to every
first install for scripts almost nobody in this friend group types. We precache Latin and Latin
Extended only. Offline, text in other scripts falls back to the system font (still readable, a
different face). Online, the browser fetches the other subsets from the network when a page needs
them, as before. Change the two `assets/inter-*` globs in `vite.config.ts` to add subsets.

## What is never cached

There is **no runtime caching at all** (`runtimeCaching: []`). `scripts/check-dist.mjs` fails the
build if `dist/sw.js` registers anything except the navigation route, or mentions `supabase`
(apart from the app's own `vendor-supabase-*.js` chunk name).

- **`*.supabase.co` (REST, Auth, Storage, Realtime).** The worker has no route for these origins, so
  they always go to the network. Cached auth or data responses would be stale at best and a replayed
  single-use token at worst.
- **`?code=` navigations.** A PKCE email-confirmation or recovery link opens
  `/login?verified=1&code=...`. The worker answers that navigation with the precached shell and
  **does not store the URL**; Workbox serves precache entries by exact path, and the navigation
  fallback serves `index.html` without caching the request URL. The client then exchanges the code
  with Supabase over the network. Verified in Chromium: Cache Storage holds no URL with a query string
  other than Workbox's own `?__WB_REVISION__=` cache-busters.
- **Anything under `/assets/` that is not in the precache, and navigations to static files**
  (`/robots.txt`, `/sw.js`, `/anything.png`). These are on the fallback's denylist and go to the
  network, so offline they fail like any website. Avoid designing an app route whose last segment
  ends in one of the denylisted extensions (for example a profile handle ending in `.png`).
- No background sync, no offline mutations or queued writes. The only handlers besides precaching are
  the `push` and `notificationclick` handlers in `public/push-sw.js` (see below). They show a notification
  and open the app, and cache nothing.

### Auth interplay

The shell is public code, so serving it from cache reveals nothing. A signed-in user who goes offline
keeps their session in `localStorage`, so the shell opens signed in (and shows the offline banner);
their data does not load from the network. The last Home (the access answer, the feed's posts, this
week's own check-ins and the latest report) is kept on the device and can show offline, marked by the
offline banner; a refresh is attempted when the network returns. Nothing else is kept. A signed-out
user offline sees `/login`. Signing in or out needs the network. The kept data is a query cache in
`localStorage`, not the service worker, and it is described in [architecture.md](architecture.md#the-query-cache-kept-on-the-device). `/home` signed out redirects to `/login` **without** a `next` parameter, which matters
because the manifest's `start_url` is `/home`: opening the installed app signed out lands on a clean
sign-in page. `/login?next=...` and `/login?verified=1&code=...` work unchanged with the worker in control.

## Update flow

`registerType: 'prompt'`. A new deploy produces a new `sw.js`; the browser installs it in the
background and it **waits**. The app then shows a persistent toast, "A new version is available",
with **Reload** and a dismiss button. Reload calls `updateSW(true)`, which activates the new
worker and reloads the page. Dismissing keeps the old version until the next full close or reload, and
re-arms the prompt: a later deploy that produces another waiting worker prompts again in the same tab.
There is no `skipWaiting`/`clientsClaim`, so a tab never changes version underneath the person using it.

- Only one toast is ever shown (fixed toast id, plus a guard that is reset on dismiss).
- The controller checks for an update every 60 minutes and when the tab becomes visible again (at
  most once every 5 minutes), because installed PWAs can stay open for days.
- "Ready to work offline" is silent, and a failed registration is silent (nothing useful to tell a
  person who cannot act on it).
- The `vite:preloadError` reload guard in `src/app/preload-error.ts` still handles chunk failures.

## Online and offline status

`useOnlineStatus` wraps `navigator.onLine` with `useSyncExternalStore`. `OfflineBanner` renders in
`AppShell` (below the top bar) and in `CenteredPage` / `AuthLayout`, as a `role="status"` live region
that is always in the DOM, so the message is announced when it appears. Copy: "You're offline. What you
see may be out of date." It never claims anything was saved.

`navigator.onLine` is a hint: `false` is reliable, `true` only means "a network interface is up". A
captive portal or dead Wi-Fi still reads as online, and then requests simply fail through the normal
error states. The banner takes no space while online, so it pushes content down by one strip when it
appears.

## Manifest and icons

Name "The Mirror", `start_url` `/home`, `scope` and `id` `/`, `display: standalone`, theme `#111318`
(the dark sidebar colour), background `#f4f5f7`. Icons: 192 and 512 (`any`) and a 512 `maskable`.

Icons are generated from `public/pwa-icon.svg` (the "reflection" mark on its dark rounded square) with
`@vite-pwa/assets-generator`; the PNGs and `favicon.ico` are **committed**, so a normal build
needs no image tooling. To regenerate after changing the SVG or `pwa-assets.config.ts`:

```sh
npm run pwa:assets
```

The maskable icon pads the mark to the central 80% safe zone on the ink `#252a27`; the iOS icon
(`apple-touch-icon-180x180.png`) is opaque and full-bleed. The generator uses `sharp`, which is
already in `node_modules` (through `wrangler`); it writes only into the project.

## Dependency notes

- `workbox-window` is an explicit dev dependency (7.4.1, the version `vite-plugin-pwa` resolves to)
  because `virtual:pwa-register` imports it, and that import should not depend on hoisting.
- **`overrides: { "workbox-build": { "glob": "14.0.9" } }`** in `package.json`. Why: `workbox-build`
  (used by `vite-plugin-pwa` to generate the service worker) pulls in `glob` 11, whose
  `minimatch`/`glob` chain produced 4 moderate `npm audit` findings. The override moves it to a
  patched `glob`. It is **build-time only**: nothing from `workbox-build` ships to browsers. It is
  safe because `workbox-build` only calls `globSync(pattern, { cwd, follow, ignore })`, which is the
  same in glob 14. **Remove it** when `workbox-build` moves past glob 11 or `npm audit` is clean without
  it (try deleting the override, `npm install`, `npm audit`).

## Testing locally

```sh
npm run build && npm run preview          # http://localhost:4173, the plain Vite server
npm run preview:cf                         # http://localhost:8787, the Workers emulator
```

Open DevTools, Application, Service Workers. Offline: tick "Offline", then navigate to a deep link
you visited. The first load installs the worker, the second one (a reload) is controlled by it.

To simulate an update: with the app open, change any source string, run `npm run build` again, and
in DevTools click "Update" next to the worker (or wait for a check). The toast appears; **Reload**
applies it. `vite preview` lists `dist/` at startup, so restart it after the rebuild. Install checks:
Application, Manifest (no errors; "Installability" empty).

Automated: `src/app/pwa/*.test.ts` (controller timing, no real timers), `use-online-status`,
`OfflineBanner`, and `scripts/check-dist.mjs` (manifest fields, icon files, no runtime caching, one
manifest link).

## Installing

- **Android / Chrome (and desktop Chrome, Edge):** the browser offers "Install app" in the menu once
  the site is installable. There is no in-app install button.
- **iOS / Safari:** Share, "Add to Home Screen". iOS has no install prompt, so the Home card on a Safari
  tab shows these steps (phone notifications only work once the app is installed). An installed
  iOS web app has **storage separate from Safari**, so the person signs in again in the installed
  app. Email confirmation links open in the **browser**, not the installed app; after confirming
  there, they open the installed app and sign in.

## Deployed behaviour: missing assets and stale chunks

Checked with `npm run preview:cf` (`wrangler dev`, workerd 1.20261208) using `curl`, varying
`Sec-Fetch-Mode` (`navigate`, `no-cors`, `cors`, `same-origin`), `Sec-Fetch-Dest` and `Accept`
(`text/html`, `*/*`):

| Request                     | Result in every header variation                                                       |
| --------------------------- | -------------------------------------------------------------------------------------- |
| `/assets/missing-abc123.js` | `200`, `Content-Type: text/html`, `Cache-Control: public, max-age=31536000, immutable` |
| `/some/deep/link`           | `200`, `Content-Type: text/html`, `Cache-Control: public, max-age=0, must-revalidate`  |
| `/nope.png`                 | `200`, `Content-Type: text/html`, `Cache-Control: public, max-age=0, must-revalidate`  |

All three return the `index.html` body (identical ETag). Headers did not change the outcome. The
Cloudflare asset worker bundled with the emulator only reads `Sec-Fetch-Mode: navigate` to decide
whether a **user Worker script** or the assets should handle an unmatched request; with an
assets-only deployment (ours: no `main`) every unmatched request goes to the SPA fallback. We could
not confirm this against a live Cloudflare deployment, so treat "the edge behaves the same as the
emulator" as likely, not verified.

**Consequence.** After a deploy, a tab that still runs the old version may request an old hashed
chunk that no longer exists. It receives HTML with a JavaScript URL; the browser refuses to execute
HTML as a module (MIME check), the dynamic `import()` rejects, and `vite:preloadError` fires. The
URL, however, is now cached for a year as that HTML. Hashed names normally never come back, so this is
harmless, except when a **rollback or a revert commit** re-creates a file name (hashes depend only on
file content, so reverting code reproduces the old names) that some browser cached as HTML: that
browser keeps failing to load it until its cache entry is cleared. The same poisoned HTTP-cache entry
can also be picked up by Workbox's precache fetches, which go through the HTTP cache, so a new
service worker can end up precaching HTML under a JavaScript URL.

**Mitigations in place** (none are hacks; none change the Cloudflare config):

1. `vite:preloadError` handler (`src/app/preload-error.ts`): reloads once per 10 seconds, fetching the
   fresh `index.html`; otherwise the route error page shows a Reload button.
2. The service worker's navigation denylist excludes `/assets/`, so a navigation to a missing chunk
   fails instead of being "answered" with the shell. Sub-resource requests (scripts) are not
   handled by that route at all, so they behave as above.
3. A new service worker precaches the new chunks and removes the old precache entries on activation,
   and the update toast puts a controlled version switch in the person's hands, so a PWA user rarely
   mixes versions.

**Recommended future mitigation** (not built; revisit if stale-chunk errors show up in practice): a
tiny Worker that runs **only on misses** (no `run_worker_first`, so existing assets are still served
directly by the platform) and returns `404` with `Cache-Control: no-store` for `/assets/*`, and
otherwise serves `index.html` through the assets binding. A cheaper middle ground is a much
shorter `max-age` on `/assets/*` in `public/_headers`; with the precache, returning visitors rarely
hit the network for those files, so the cost is small. Neither is done because it adds a
Worker, or changes cache policy, on an assets-only deployment.

## Will matter later

- **Reload reloads every open tab of the app** (the new worker takes over all of them). Once there is
  a composer (posts, comments), unsaved drafts must be persisted (for example to `localStorage`)
  before this ships, or tapping Reload will lose them.

## Push handlers

Web push needs `push` and `notificationclick` handlers in the worker. Workbox's `generateSW` cannot
write those, so the project keeps `generateSW` and imports a hand-written file with
`workbox.importScripts: ['push-sw.js']`. That keeps the precache, the update flow and the rules above
unchanged, and `push-sw.js` is excluded from the precache by `globIgnores`.

- `push` shows the notification from the JSON payload, with fallbacks for a payload that is missing or
  not JSON. The default title is "The Mirror" and the default link is `/home`.
- `notificationclick` closes the notification and, if an app window is open, focuses it and posts it
  `{ type: 'mirror:navigate', url }`, which the app follows with its router (no reload); otherwise it
  opens a new window at the link. The address for each kind is in
  [features/notifications.md](features/notifications.md#where-a-notification-opens).
- Pushes carry a `tag` (for example `post-<id>`), so a second push about the same post replaces the
  first banner.

If a future change adds a handler that caches or stores anything, it breaks the rules in
[What is never cached](#what-is-never-cached) and must be reviewed as a cache change.

## What is not built

Background sync, a native-style install prompt (the browser's `beforeinstallprompt`), offline data or
mutations, caching of any API data, and a Content Security Policy. The Home card does explain how to add
the app to the Home Screen on an iPhone, which is where notifications need it (see
[features/notifications.md](features/notifications.md#the-home-card)).
