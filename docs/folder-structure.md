# Folder structure

The real layout of the repository, what each folder is for, the dependency rule between them, and a
recipe for adding a feature. How the pieces behave at runtime: [architecture.md](architecture.md).

## The tree

Generated from the repository with
`git ls-files --cached --others --exclude-standard` and rendered as a tree (test files, the
wireframe, icon PNGs and `package-lock.json` left out for readability), then annotated by hand.

```text
.
├── .github/
│   ├── workflows/ci.yml           CI: install, lint, typecheck, format, test, build, check:dist, docs:check
│   ├── workflows/keep-alive.yml   daily keep_alive() call so the free Supabase project does not pause
│   └── pull_request_template.md
├── docs/                          documentation (index in README.md); wireframes/ holds the anonymized wireframe
├── public/                        copied verbatim into dist/
│   ├── _headers                   Cloudflare response headers
│   ├── robots.txt                 allows crawling so crawlers can read X-Robots-Tag: noindex
│   ├── logo.svg, favicon.svg      brand mark (favicon.svg is on a dark fill)
│   ├── pwa-icon.svg               generator source art (not precached)
│   └── pwa-*.png, maskable-*.png, apple-touch-icon-*.png, favicon.ico   generated icons, committed
├── preview.html                   dev-only screen harness (not in the production build)
├── scripts/                       Node scripts behind the npm scripts (see below)
│   ├── check-dist.mjs             post-build guard
│   ├── check-docs.mjs             docs hygiene check
│   ├── db-types.mjs               regenerate database.types.ts from the hosted DB
│   ├── preview-cf.mjs             local Workers emulator wrapper (state kept in .wrangler/)
│   ├── preview-screenshots.mjs    screenshots of the real screens through preview.html (local)
│   ├── screenshots.mjs            local visual-review tool for the wireframe comparison
│   └── supabase.mjs               project-local Supabase CLI wrapper (state kept in .cache/)
├── src/
│   ├── main.tsx                   entry: preload-error guard, PWA registration, render <App />
│   ├── env.d.ts                   Vite and PWA client types, VITE_* typings
│   ├── dev/                       preview.tsx, preview-data.ts, preview-services.ts: the harness's sample data and plain-object services (dev only)
│   ├── app/                       composition, not features
│   │   ├── App.tsx                provider tree
│   │   ├── router.tsx             the route tree
│   │   ├── RootLayout.tsx, RouteError.tsx, PageError.tsx
│   │   ├── preload-error.ts       reload guard for failed lazy chunks
│   │   └── pwa/                   pwa-controller.ts (pure, tested), register-pwa.ts (wiring)
│   ├── routes/                    one lazy page module per route; each exports `Component`
│   │   ├── home.tsx, progress.tsx, update.tsx, profile.tsx, ghost.tsx
│   │   ├── login.tsx, register.tsx, not-found.tsx
│   │   └── design.tsx             development-only component preview
│   ├── features/                  vertical slices; one folder per feature
│   │   ├── auth/
│   │   │   ├── index.ts           PUBLIC ENTRY: AuthProvider, guards, SignOutButton, useAuth, types
│   │   │   ├── forms.ts           second public entry (lazy): LoginForm, RegisterForm
│   │   │   ├── components/        AuthProvider, RequireAuth, PublicOnly, LoginForm, ...
│   │   │   ├── hooks/             auth-context.ts, use-auth.ts
│   │   │   ├── services/          the ONLY code here that may import Supabase; recovery-marker.ts keeps the reset-link marker in sessionStorage
│   │   │   └── types/             AuthUser, AuthStatus, AuthChangeEvent, ...
│   │   ├── access/                who may see the group (membership gate, admin check)
│   │   │   ├── index.ts           PUBLIC ENTRY: RequireAccess, RequireAdmin, useAccess, useGroupAccess (the one "may this person read the group" check), types
│   │   │   ├── components/        RequireAccess, RequireAdmin, WaitingForApproval
│   │   │   ├── hooks/             use-access.ts (TanStack Query), access-service-context.ts
│   │   │   ├── services/          calls the is_member() and is_admin() functions
│   │   │   └── types/             Access
│   │   └── membership/            proposals and votes (a notice on Home, the circle sheet)
│   │       ├── index.ts           PUBLIC ENTRY: MembershipNotice, MembershipSheet, MembershipServiceContext, types
│   │       ├── components/        MembershipNotice, MembershipSheet, InviteBlock, WaitingList, ProposalList, MemberList
│   │       ├── hooks/             use-membership.ts (TanStack Query), membership-service-context.ts
│   │       ├── services/          the RPCs: waiting_accounts, propose_member, vote_on_proposal, ...
│   │       └── types/             WaitingAccount, Proposal, MembershipAction
│   │   └── home/                  the four numbers Home shows, counted by the database in one request
│   │       ├── index.ts           PUBLIC ENTRY: useHomeCounts, homeKeys, HomeServiceContext, types
│   │       ├── hooks/             use-home-counts.ts (TanStack Query), home-service-context.ts
│   │       ├── services/          the one RPC: home_counts
│   │       └── types/             HomeCounts
│   ├── components/                shared UI, no business logic
│   │   ├── ui/                    shadcn-style primitives (button, card, input, sheet, popover, ...), use-return-focus.ts and the Toaster
│   │   ├── common/                states (loading, empty, error), FormField, OfflineBanner, ConfirmableAction (ask, then Confirm), ...
│   │   ├── layout/                AppShell, AuthLayout, CenteredPage, Topbar, PageHeader, BrandMark
│   │   └── navigation/            Sidebar, BottomNav (the floating pill), nav-items.ts (the lists of destinations: members and the Ghost), use-nav-items.ts (picks the list for the role)
│   ├── hooks/                     app-wide hooks (use-online-status.ts)
│   ├── lib/                       shared helpers, none tied to a feature or to React components
│   │   ├── errors.ts              AppError and error mapping
│   │   ├── query/query-client.ts  TanStack Query defaults and the key-factory convention (uses @tanstack/react-query, so not framework-free)
│   │   ├── query/stale-times.ts   how long each kind of data stays fresh (circle lists, own check-ins)
│   │   ├── use-online.ts          useOnline(): whether the browser thinks it is online
│   │   ├── supabase/              client.ts (the one client) and database.types.ts (generated shape)
│   │   ├── safe-next.ts           redirect-target sanitiser
│   │   └── avatar.ts, utils.ts
│   ├── config/                    env-validation.ts (pure), env.ts, pwa-navigation.ts (shared with vite.config.ts)
│   ├── styles/globals.css         Tailwind import, design tokens, base styles
│   └── test/                      setup.ts, TestProviders.tsx, fake-auth-service.ts, fake-access-service.ts
├── supabase/                      config.jsonc, README.md, .gitignore
│   ├── migrations/                the schema: 20261215120000_core_schema.sql, 20261215150000_membership_votes.sql (+ .gitkeep)
│   └── tests/                     RLS tests on PGlite: supabase-shim.sql, harness.mjs, rls.test.mjs, membership.test.mjs
├── README.md                      project overview, setup, scripts table, docs index
├── index.html                     HTML shell (icons, theme colour; the manifest link is injected at build)
├── vite.config.ts                 plugins, secret guard, vendor chunk, PWA config, Vitest config
├── wrangler.jsonc                 Cloudflare Workers static-assets config
├── eslint.config.js               lint rules including the layering rules
├── tsconfig.json, tsconfig.app.json, tsconfig.node.json
├── pwa-assets.config.ts           icon generator config (`npm run pwa:assets`)
├── components.json                shadcn CLI config (the CLI itself is not a dependency)
├── .env.example                   the two public variables, empty
├── .nvmrc, .npmrc, .editorconfig, .prettierrc, .prettierignore, .gitignore
└── package.json, package-lock.json
```

Folders that exist only on a developer's machine and are git-ignored: `node_modules/`, `dist/`,
`.cache/` (Supabase CLI state, optional shadcn cache), `.wrangler/` (emulator state),
`.screenshots/` and `.local/` (local-only tooling and credentials, never committed).

## What each top-level folder is for

| Folder      | Purpose                                                                                                                                                                                        |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `src/`      | All application code (see below).                                                                                                                                                              |
| `public/`   | Static files copied to `dist/` unchanged. `_headers` and `robots.txt` matter for deployment, the icons for the PWA.                                                                            |
| `scripts/`  | Plain Node (`.mjs`) scripts, each behind an npm script. Run in Node, so they are linted with Node globals and are not part of the app bundle. Their unit tests sit beside them (`*.test.mjs`). |
| `supabase/` | Supabase CLI configuration (`config.jsonc`), `migrations/` (the schema, see [database.md](database.md)) and `tests/` (RLS tests that run in `npm test`). There is no local Supabase stack.     |
| `docs/`     | All documentation. `README.md` links every file here.                                                                                                                                          |
| `.github/`  | CI workflow and the pull request template.                                                                                                                                                     |

Inside `src/`, the rule of thumb: if it knows about a product concept (auth, later groups, feed),
it belongs in `features/<name>/`; if it would make sense in any app, it is in `components/`,
`hooks/` or `lib/`; `app/` wires things together; `routes/` holds thin pages that compose features
and components.

## The dependency rule

```text
routes / components / app  ->  features (public entry only)  ->  features/<name>/services  ->  lib/supabase
```

ESLint enforces two things (see [architecture.md](architecture.md#layers-and-the-dependency-rule)):

1. **Supabase only from `src/features/*/services/**` and `src/lib/**`.** `@supabase/*` and
   `@/lib/supabase` are rejected everywhere else (tests excepted).
2. **Features through their public entries only.** From outside a feature you may import
   `@/features/<name>` (its `index.ts`) and `@/features/<name>/forms` (its optional `forms.ts`), and
   nothing deeper: `@/features/auth/services/...` or `@/features/auth/components/...` is a lint
   error, as is a relative path that climbs into another feature. Files inside a feature import
   each other freely.

The public entry is what makes a feature replaceable and keeps the bundle honest. `forms.ts` exists
as a separate entry so the lazily loaded sign-in pages can pull in `react-hook-form` and `zod`
without the initial bundle paying for them.

## How to add a feature

Example: a `groups` feature. Names are illustrative; nothing named `groups` exists yet.

1. **Folder.** `src/features/groups/` with `components/`, `hooks/`, `services/`, `types/` and an
   `index.ts`. The ESLint rules read `src/features/*` at startup, so the new feature is covered
   without editing the config.
2. **Types.** `types/index.ts` with the app's own shapes. Never export a Supabase type from a
   feature; map it inside the service.
3. **Service.** `services/groups-service.ts` wraps each call with `getSupabase()` and throws
   `AppError` (use `toAppError` / `fromSupabaseError`). Test it by mocking `getSupabase` at that
   boundary, as `supabase-auth-service.test.ts` does. If a service needs to be swappable in tests,
   define an interface like `AuthService` and a fake in `src/test/`.
4. **Query keys and hooks.** One key factory (`groupKeys`, general to specific) and `useQuery` /
   `useMutation` hooks in `hooks/` that call the service. Components never call a service or Supabase
   directly and never write key arrays inline.
5. **Components.** In `components/`; compose shared UI from `src/components/ui` and `common`.
6. **Public entry.** `index.ts` exports only what other code needs (components, hooks, types). If a
   screen needs heavy form libraries, put the forms in `forms.ts` and import that entry only from the
   lazy route.
7. **Route.** Add `src/routes/<page>.tsx` exporting `Component`, then register it in
   `src/app/router.tsx` with `lazy: () => import('@/routes/<page>')` and `handle: { title }`, inside
   `RequireAuth` (and `AppShell` if it is a signed-in page). Keep pages thin.
8. **Navigation.** If it is a primary destination, add it to `src/components/navigation/nav-items.ts`
   (the sidebar and the pill navigation both render that list).
9. **Database first.** Any table the feature reads needs RLS enabled with policies before the UI
   relies on it, in a migration under `supabase/migrations/`. Regenerate `database.types.ts`
   (`npm run db:types`).
10. **Tests and docs.** Colocate `*.test.ts(x)`; test the service, the hooks and the main
    components with fakes (never real Supabase). Update the docs: this tree, [architecture.md](architecture.md)
    if the flow changes, and a note in [decisions.md](decisions.md) for any real decision.
11. **Checks.** `npm run lint`, `typecheck`, `format:check`, `test`, `build`, `check:dist`,
    `docs:check`.

## Planned feature folders (not created yet)

These are intentions drawn from [product-notes.md](product-notes.md) and the placeholder pages. **None of
these folders exists**, and the names, boundaries and even the list may change.

| Planned folder  | Intended scope                                                                                     |
| --------------- | -------------------------------------------------------------------------------------------------- |
| `feed`          | Group activity feed, reactions and comments                                                        |
| `groups`        | The group, membership proposals and votes                                                          |
| `progress`      | The My Progress views and history                                                                  |
| `metrics`       | Structured check-ins (weight, steps, ...) and missing-data handling                                |
| `showing-off`   | Optional photo posts for peer feedback                                                             |
| `peer-reviews`  | Attributed ratings of Showing Off posts                                                            |
| `notifications` | Preferences, nudges and phone push (the push handler is `public/push-sw.js`, see [pwa.md](pwa.md)) |
| `challenges`    | Group challenges and the weekly leaderboard                                                        |
| `ghost-admin`   | The restricted administration console (role enforced in the database)                              |

## Where the rest fits

- **`scripts/`**: anything that must run in Node and is behind an npm script (`check:dist`,
  `docs:check`, `db:types`, `supabase`, `preview:cf`, `screenshots`). New scripts get a README
  scripts-table row (`docs:check` fails otherwise).
- **`supabase/`**: migrations go in `supabase/migrations/`, with tests in `supabase/tests/` (see [database.md](database.md)). Run the CLI only through
  `npm run supabase -- <args>`; see [supabase/README.md](../supabase/README.md).
- **`public/`**: files served as-is. Header and cache rules for them live in `public/_headers`
  ([deployment.md](deployment.md#8-spa-routing-_redirects-and-_headers)); PWA icons are generated
  ([pwa.md](pwa.md#manifest-and-icons)).
- **`docs/`**: keep `README.md`'s docs index in sync; `docs:check` verifies links.
