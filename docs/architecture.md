# Architecture

How the pieces fit together. Everything here was read from the code; where a convention exists but
no feature uses it yet (server data fetching, for example), that is said explicitly. Related:
[folder-structure.md](folder-structure.md) (where files go), [auth.md](auth.md),
[pwa.md](pwa.md), [decisions.md](decisions.md).

## Overview

The Mirror is a static single-page app. There is no application server: the browser holds a
publishable Supabase key and talks to the hosted Supabase project directly, so **row level security
(RLS) in Postgres is the only access boundary**. The built files (`dist/`) are served by Cloudflare
Workers static assets, with a service worker that precaches the app shell.

| Part                       | Where                                                             | Notes                                                     |
| -------------------------- | ----------------------------------------------------------------- | --------------------------------------------------------- |
| App composition            | `src/main.tsx`, `src/app/`                                        | Providers, route tree, error pages, PWA registration      |
| Pages                      | `src/routes/`                                                     | One lazy module per route, each exports `Component`       |
| Features (vertical slices) | `src/features/<name>/`                                            | Today `auth` and `access`                                 |
| Shared UI                  | `src/components/`                                                 | `ui/` primitives, `common/` states and forms, layout, nav |
| Shared logic               | `src/lib/`, `src/config/`, `src/hooks/`                           | Errors, query client, Supabase client, env validation     |
| Build and delivery         | `vite.config.ts`, `wrangler.jsonc`, `public/_headers`, `scripts/` | Vite, Workbox, Workers config, guards                     |

## Layers and the dependency rule

```mermaid
flowchart TD
  Routes["src/routes and src/app<br/>(pages, route tree)"]
  Features["src/features/name<br/>(public entry: index.ts, forms.ts)"]
  Services["features/name/services<br/>(the only Supabase callers)"]
  Lib["src/lib<br/>(errors, query client, supabase client)"]
  Components["src/components<br/>(ui, common, layout, navigation)"]
  Routes --> Features
  Routes --> Components
  Features --> Services
  Features --> Components
  Services --> Lib
  Components --> Lib
```

Two boundaries, both enforced by ESLint (`eslint.config.js`, allow-list style so new folders are
covered by default):

1. **Supabase is reachable only from `src/features/*/services/**` and `src/lib/**`.** Importing
   `@supabase/*` or `@/lib/supabase` from a route, component, hook or `src/app` is an error (tests
   may import it to mock it). Static imports, re-exports and dynamic `import()` are all checked.
2. **A feature is used through its public entries only:** `@/features/<name>` and
   `@/features/<name>/forms`. Code outside the feature, including other features, must not import
   its `services`, `components`, `hooks` or `types`. Files inside a feature import each other freely.
   Relative imports that climb into another feature are caught up to four folders deep.

`require()` is not covered; the codebase is ESM only. The rule is a guard rail against drift, not a
security measure: the security boundary is RLS.

## Provider tree and where things live

`src/main.tsx` installs the `vite:preloadError` guard and calls `registerPwa()` (production only)
before rendering. `src/app/App.tsx` builds the tree:

```text
StrictMode
└─ App
   └─ QueryClientProvider            (TanStack Query, defaults from createQueryClient)
      ├─ AuthProvider                (session state, driven by AuthService.onChange)
      │  └─ RouterProvider           (createBrowserRouter(routes), react-router/dom)
      │     └─ RootLayout            (document title from the route's handle.title)
      │        └─ ... PublicOnly / RequireAuth, AuthLayout / AppShell, route pages
      └─ Toaster                     (sonner, mounted once, next to the router)
```

- **`Toaster`** is the only toast host. The PWA "A new version is available" prompt uses the same
  `toast()` call.
- **`OfflineBanner`** is not global: `AppShell` renders it below the topbar and `CenteredPage` (the
  sign-in pages and the error page) renders it under the brand header. It is a `role="status"` live
  region driven by `useOnlineStatus`.
- **PWA registration** happens in `main.tsx` through `src/app/pwa/register-pwa.ts`. Nothing in the
  React tree depends on the service worker.
- `HydrateFallback` is `FullPageLoading`; every route's `ErrorBoundary` is `RouteError`, except pages
  inside the shell, which use `PageError` (see Error handling).

## Data flow

```mermaid
flowchart LR
  Page["Route page or component"] --> Hook["Feature hook<br/>(useQuery or useMutation)"]
  Hook --> Service["Feature service"]
  Service --> Client["getSupabase()<br/>(src/lib/supabase/client.ts)"]
  Client --> Api["Supabase API<br/>(Auth, PostgREST)"]
  Api --> Db[("Postgres with RLS")]
  Service -- "throws AppError" --> Hook
  Hook --> Cache[("TanStack Query cache")]
  Cache --> Page
```

This is the convention documented in `src/lib/query/query-client.ts`. **No feature fetches server
data yet** (there are no tables), so only the auth part of this picture is implemented, and it does
not use TanStack Query: it is a context fed by `AuthService`. When the first data feature lands it
follows the diagram above.

### Query conventions

- Defaults (`createQueryClient`): `staleTime` 30 s, `refetchOnWindowFocus` on, **one** retry and only
  for failures that might be temporary (network, 5xx, unknown). `auth`, `forbidden`, `not_found`,
  `validation`, `rate_limited`, `unconfigured` and any 4xx status are never retried.
- **Freshness is per kind of data** ([D-67](decisions.md#d-67-each-kind-of-data-stays-fresh-for-as-long-as-it-can-be-trusted)).
  A fresh answer is not asked for again on focus or on mount, and a mutation invalidates what it
  changes whatever the time. The feed, the live standings and the Home counts keep the 30 s default.
  The circle lists and pending ratings stay fresh for 5 minutes, the caller's own check-ins for 10
  (`lib/query/stale-times.ts`), and the weekly report until the next one is due (Sunday 23:55 IST,
  worked out from the newest report's week).
- **Query keys come from one factory per feature**, from general to specific, so invalidating a
  prefix invalidates everything under it. Never write key arrays inline in components:

  ```ts
  export const groupKeys = {
    all: ['groups'] as const,
    list: () => [...groupKeys.all, 'list'] as const,
    detail: (id: string) => [...groupKeys.all, 'detail', id] as const,
  }
  ```

- The query cache is cleared on sign-out and when the signed-in user id changes, so cached data never
  outlives the person it belongs to (see the auth flow below).

### The query cache kept on the device

Home and Progress open at once from the last visit: the cache is written to `localStorage` under one
key (`lib/query/persist.ts`) and read back at start, while the newest answers load. Only these are kept:
the access answer, the first page of the feed's posts, this week's own daily check-ins and workout posts, and the latest
published report. Body check-ins, the check-in history, notifications, ratings and their raters,
comments, the circle, profiles and push subscriptions are never written to the device. A stored copy is
dropped after 24 hours, and when the shape of what is stored changes the `buster` in that file is bumped (it is `v2` since the feed moved to cursor paging and only its first page is stored). Filtered feeds and single posts are never stored.
The copy is removed on sign-out, when nobody is signed in (including a session that expired while the app
was closed), when a different person signs in on the same device, and when the database says a member may
no longer enter. Those queries also keep their `gcTime` at the same 24 hours, so they stay in memory long
enough to be written to the device after a visit to another page. Photo links inside the feed expire within
the hour and are signed again when a photo fails; the links themselves are also kept on the device, with their expiry, in their own key (`lib/signed-url-cache.ts`) and removed on sign-out.

## Auth and session flow

`AuthService` (`features/auth/services/auth-service.ts`) is the seam between the UI and Supabase.
`AuthProvider` has no "get session" call: it is driven only by `service.onChange`, and `status` stays
`loading` until the first event, so guards wait instead of redirecting too early.

```mermaid
flowchart TD
  Sb["supabase-js onAuthStateChange"] --> Map["supabaseAuthService maps events synchronously<br/>INITIAL_SESSION to INITIAL<br/>SIGNED_IN, SIGNED_OUT, USER_UPDATED pass through<br/>TOKEN_REFRESHED and others are ignored"]
  Map --> Prov["AuthProvider.onChange callback"]
  Prov --> Clear{"SIGNED_OUT, or user id changed?"}
  Clear -- yes --> Wipe["queryClient.clear()"]
  Clear -- no --> Keep["keep the cache"]
  Wipe --> State["setState: authenticated or unauthenticated<br/>(skipped if nothing changed)"]
  Keep --> State
  State --> Ctx["AuthContext value: status, user, isConfigured, signIn, signUp, signOut"]
  Ctx --> Guards["RequireAuth and PublicOnly"]
  Guards --> Loading["loading: FullPageLoading, no redirect"]
  Guards --> Out["unauthenticated in the shell: redirect to /login with a sanitised next"]
  Guards --> In["authenticated on /login or /register: redirect to the sanitised next, else /home"]
```

Session changes always arrive through `onChange`, which supabase-js emits before the action's
promise resolves. The sign-in form does nothing on success; the register form only switches to its
"check your email" view when `signUp` returns `confirmation_required`. When Supabase is not configured the provider uses `unconfiguredAuthService`: it emits
`INITIAL` with no user and rejects every action with an `unconfigured` `AppError`. Full flows,
the `next` sanitiser, PKCE and passwords: [auth.md](auth.md).

## Route tree

Defined in `src/app/router.tsx`. Pages are lazy modules (`lazy: () => import('@/routes/...')`);
titles come from `handle.title`.

```text
RootLayout  (ErrorBoundary: RouteError, HydrateFallback: FullPageLoading)
├─ /                       loader: redirect to /home                     (not guarded)
├─ PublicOnly              layout route, signed-in people are sent on
│  └─ AuthLayout           centred page with the brand header
│     ├─ /login
│     └─ /register
├─ RequireAuth             layout route, signed-out people go to /login?next=...
│  └─ RequireAccess        layout route, signed-in non-members see "Waiting for approval"
│     └─ AppShell          sidebar, topbar, bottom nav, offline banner
│        └─ PageError      page crashes render inside the shell
│           ├─ /home
│           ├─ /progress
│           ├─ /update     placeholder for the composer
│           ├─ /profile
│           └─ RequireAdmin   layout route, shows nothing to anyone who is not the Ghost
│              └─ /ghost      in no navigation
├─ /design                 development builds only (import.meta.env.DEV)  (not guarded)
└─ *                       404 page                                       (not guarded)
```

`RequireAuth`, `RequireAccess`, `RequireAdmin` and `PublicOnly` are convenience: they decide what
the interface shows. They are not a security boundary. `RequireAccess` asks the database whether the
caller is a member (or the Ghost) through the `access` feature, see
[auth.md](auth.md#the-access-gate-membership). Without Supabase configuration nobody can sign in, so
it steps aside. `RequireAdmin` is a placeholder for the Ghost's later UI: the Ghost's role comes from
`is_admin()`, and anyone else gets an empty page.

## Error handling

- **`AppError`** (`src/lib/errors.ts`) is the one error type the UI sees: a `code` (`auth`,
  `network`, `not_found`, `forbidden`, `validation`, `rate_limited`, `unconfigured`, `unknown`), a
  user-safe `message` from our own copy, and the raw error in `cause` (never shown). Services wrap
  every backend call and throw `AppError`; `toAppError` is safe to call on anything caught. Mapping
  uses Postgres/PostgREST codes, supabase-js auth codes and class names, then HTTP status.
  `src/lib/errors.ts` deliberately does not import supabase-js.
- **Route error boundaries.** `RouteError` (full page, with a Reload button) is the root boundary.
  `PageError` renders inside the shell's content area so the navigation survives a page crash. Both
  show generic copy; React Router logs the real error.
- **`vite:preloadError` guard** (`src/app/preload-error.ts`). After a deploy, an open tab can request
  a lazy chunk that no longer exists. The guard reloads the page once per 10 seconds (timestamp in
  `sessionStorage`) to pick up the new `index.html`; if storage is unavailable it does nothing and
  the route error page's Reload button takes over, so a genuinely broken chunk cannot cause a reload
  loop.
- **Forms** show form-level `FormAlert`s and field errors from our copy only; see [auth.md](auth.md)
  for the no-enumeration rules.

## Environment and secret safety

- The browser holds only the public **publishable key** (`sb_publishable_...`), safe because RLS
  protects the data. The legacy `anon` key is not accepted.
- `src/config/env-validation.ts` is pure and dependency-free so two callers share it: the app
  (`src/config/env.ts`, which yields `{ configured: false, reason }` instead of throwing) and
  `vite.config.ts`, which **fails `dev`, `build` and the tests** when any `VITE_*` variable holds an
  `sb_secret_` key or a `service_role` JWT. The error names the variable, never the value.
- The Supabase client (`src/lib/supabase/client.ts`) is `null` unless the environment is valid;
  `getSupabase()` throws an `unconfigured` `AppError` instead.
- `npm run check:dist` scans `dist/` for secret-shaped values as a second line of defence.
- **What RLS protects.** The schema in `supabase/migrations/` is deny-by-default: row level security
  on every table, no client privileges until granted, a single group whose members are the rows in
  `memberships`, and an admin (the Ghost) listed in `app_admins`. Tables, the access matrix and the
  RLS tests are in [database.md](database.md). The only thing in `src/` that asks the database anything yet is the access gate, which calls `is_member()` and `is_admin()` and reads no table.
- Vitest runs with both variables empty, so tests are always "unconfigured" whatever is in a
  developer's `.env.local`.

## Security model

- **RLS is the only boundary.** Anyone can call the API with the publishable key. Every future table
  needs RLS enabled and policies written; hiding something in the UI is never protection. There are
  no tables or policies yet.
- **An account is not a membership.** Signing up creates an identity and nothing else. Group data
  will require membership (granted by proposal and vote), enforced by RLS. A signed-in non-member
  must get no group data from the API.
- **Roles never come from `user_metadata`**, which the signed-in user can edit. The Ghost role must
  come from a database table under RLS (or `app_metadata`, which only the server writes).
- **`displayName` is display-only.** It is never used for authorisation, uniqueness or identity.
- The session lives in `localStorage` (supabase-js default), so XSS would expose tokens: no
  `dangerouslySetInnerHTML`, no raw HTML from users. A Content-Security-Policy limits scripts and
  connections to this origin and Supabase.
- `next` redirect targets are attacker-controlled and pass through `safeNext` before use.
- Responses carry `nosniff`, `X-Frame-Options: DENY`, a strict `Referrer-Policy`, a
  `Permissions-Policy`, a Content-Security-Policy and `X-Robots-Tag: noindex, nofollow` (`public/_headers`).

## PWA and caching model (summary)

Details in [pwa.md](pwa.md). `vite-plugin-pwa` (`generateSW`, prompt mode) precaches the built app
shell, every lazy route chunk, icons, the manifest and the Latin Inter subsets. There is **no
runtime caching**: Supabase traffic and `?code=` auth callbacks always go to the network.
Navigations are answered with the precached `index.html` (except under `/assets/` and for known
static-file extensions). A new service worker waits; an "A new version is available" toast with a
Reload button applies it, so a tab never changes version underneath someone. The worker is
production only. `scripts/check-dist.mjs` fails the build if `sw.js` gains a runtime route, a
default or catch handler, or a Supabase URL.

## Dependency rules enforced by tooling

| Rule                                                        | Enforced by                                                        |
| ----------------------------------------------------------- | ------------------------------------------------------------------ |
| Supabase only in `features/*/services` and `src/lib`        | ESLint `no-restricted-imports` and `no-restricted-syntax`          |
| Features used through `@/features/<name>` and `/forms` only | ESLint (same rules, per-feature blocks generated from the folders) |
| No warnings, type-aware rules on `src/`                     | `npm run lint` (`--max-warnings 0`)                                |
| Strict TypeScript, `erasableSyntaxOnly`, no unused locals   | `tsc -b` (`tsconfig.app.json`, `tsconfig.node.json`)               |
| Exact dependency versions, supported Node only              | `.npmrc` (`save-exact`, `engine-strict`)                           |
| No secrets in `VITE_*`                                      | `vite.config.ts` plugin, then `check:dist`                         |
| Workers SPA setting, PWA files, no runtime caching          | `npm run check:dist`                                               |
| Doc links, scripts table, forbidden strings                 | `npm run docs:check`                                               |
| Formatting and class order                                  | Prettier with the Tailwind plugin (`format:check`)                 |

Only the lazy `forms` entry loads `react-hook-form` and `zod`, and `@supabase/*` has its own
`vendor-supabase` chunk; both are convention plus bundle structure, not lint rules.

## How to add a feature (recipe)

Full version with file names: [folder-structure.md](folder-structure.md#how-to-add-a-feature). In
short:

1. Create `src/features/<name>/` with `services/`, `hooks/`, `components/`, `types/` and a public
   `index.ts` (add `forms.ts` only if there are heavy forms to lazy-load).
2. Write the service first: each call wraps Supabase, throws `AppError`, returns app types (no
   Supabase types leak out). Add a key factory and `useQuery`/`useMutation` hooks.
3. Add a lazy route module in `src/routes/`, register it in `src/app/router.tsx` with
   `handle.title` inside the right guard, and add a nav item if it is a primary destination.
4. Tests next to the code (use `FakeAuthService`-style fakes; never real Supabase), then update the
   docs. The ESLint feature list is generated from the folders, so the new feature is covered
   automatically.
5. Security first: write the RLS policies for any table before the UI relies on it.
