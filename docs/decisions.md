# Decisions

A log of the significant decisions made while building the foundation (pull requests #1 to #9),
newest information last within each entry. Each entry has a context, the decision, its
consequences, a status and where to read more. After the log come the **known limitations** and the
**open decisions that need the owner's call**.

Conventions: "Accepted" means it is in the code or config today. "Accepted, not verified live" means
it depends on a real Supabase project or a real Cloudflare deployment that has not been exercised
yet ([verification.md](verification.md)). Pull request numbers refer to the squash-merge commits on
`main`.

## Index

| #    | Decision                                                                     | Area                            |
| ---- | ---------------------------------------------------------------------------- | ------------------------------- |
| D-01 | Vite 8, React 19, TypeScript 6                                               | Tooling                         |
| D-02 | ESLint 10 with flat config and type-aware rules                              | Tooling                         |
| D-03 | Node engines range                                                           | Tooling                         |
| D-04 | Exact dependency pins                                                        | Tooling                         |
| D-05 | Project-local isolation policy                                               | Tooling                         |
| D-06 | Cloudflare Workers static assets, not Pages                                  | Deployment                      |
| D-07 | SPA fallback through `not_found_handling`                                    | Deployment                      |
| D-08 | `robots.txt` allows crawling, `X-Robots-Tag` says noindex                    | Deployment                      |
| D-09 | Publishable key, not the legacy anon key                                     | Security                        |
| D-10 | Registration model: an account is not a membership                           | Security                        |
| D-11 | No group or member name is hardcoded                                         | Product                         |
| D-12 | Light theme only                                                             | Design                          |
| D-13 | Tailwind 4 with two breakpoints (641px and 901px)                            | Design                          |
| D-14 | Hand-written shadcn-style components, CLI on demand                          | Design                          |
| D-15 | Self-hosted Inter                                                            | Design                          |
| D-16 | Anonymized wireframe committed to the repository                             | Process                         |
| D-17 | Screenshot tooling with a project-local Chromium                             | Process                         |
| D-18 | React Router 8 in data mode with layout routes                               | App                             |
| D-19 | Supabase CLI 3.x as a dev dependency                                         | Tooling                         |
| D-20 | Environment validation without dependencies, plus a build guard              | Security                        |
| D-21 | `zod` only in the forms chunk, supabase-js in its own chunk                  | App                             |
| D-22 | `AuthService` interface, provider driven only by `onAuthStateChange`         | Auth                            |
| D-23 | PKCE and the cross-device confirmation caveat                                | Auth                            |
| D-24 | No account enumeration                                                       | Auth                            |
| D-25 | `next` sanitiser                                                             | Auth                            |
| D-26 | Passwords: 8 characters minimum, 72 bytes maximum                            | Auth                            |
| D-27 | One error type (`AppError`) and TanStack Query defaults                      | App                             |
| D-28 | PWA: prompt-mode updates, no runtime caching, precache scope                 | PWA                             |
| D-29 | Navigation fallback denylist is an explicit extension list                   | PWA                             |
| D-30 | Stale chunks under Workers SPA mode: accept and mitigate                     | PWA                             |
| D-31 | GitHub workflow                                                              | Process                         |
| D-32 | Documentation checks in CI                                                   | Process                         |
| D-33 | Product decisions recorded (15 Dec 2026)                                     | Product                         |
| D-34 | Database foundation: single group, RLS, no-edit check-ins                    | Database                        |
| D-35 | Membership by proposal and vote                                              | Database                        |
| D-36 | One-year retention, sleep rule, roast copy and the remaining features        | Database and app                |
| D-37 | Photo cleanup by a queue and a daily Edge Function, and batched rating reads | Database, Edge Function and app |
| D-38 | Phone notifications by web push, a database trigger and an Edge Function     | Database, Edge Function and app |
| D-44 | Body metrics are readable by their owner only                                | Database and privacy            |
| D-45 | Only confirmed emails can wait or be admitted                                | Database and auth               |
| D-46 | The Ghost dashboard and the admin log                                        | Database and app                |
| D-47 | Confirm before propose and admit, and show the votes needed                  | Database and app                |
| D-48 | One strict photo path everywhere                                             | Database and Edge Function      |
| D-49 | A Content-Security-Policy, reset only from a link, a late service worker     | Security and PWA                |

## Decision log

### D-01 Vite 8, React 19, TypeScript 6

- **Context.** A greenfield single-page app wanting the current toolchain.
- **Decision.** Vite 8 (Rolldown-based, so chunking is configured under `build.rolldownOptions`),
  React 19, TypeScript 6.0.x. TypeScript is **held at 6.0.x** because `typescript-eslint` 8.76 declares
  `typescript >=4.8.4 <6.1.0` as its peer range; moving to a newer TypeScript means waiting for a
  typescript-eslint release that allows it.
- **Consequences.** Newer build behaviour (for example `codeSplitting.groups`); `erasableSyntaxOnly`
  is on, so no parameter properties or enums.
- **Status.** Accepted. **Reference.** PR #1; `package.json`, `tsconfig.*.json`.

### D-02 ESLint 10, flat config, type-aware rules

- **Context.** Lint must enforce architecture, not only style.
- **Decision.** ESLint 10 with `eslint.config.js`, `typescript-eslint` `recommendedTypeChecked` on
  `src/`, `eslint-plugin-react-hooks` and `react-refresh`, run with `--max-warnings 0`. The layering
  rules (D-21 context, [architecture.md](architecture.md)) are generated from the folders in
  `src/features`.
- **Consequences.** Slower lint than untyped, but real guard rails. `react-refresh` forces
  component-only exports in `.tsx` (relaxed for `components/ui`).
- **Status.** Accepted. **Reference.** PR #1, PR #6; `eslint.config.js`.

### D-03 Node engines range

- **Context.** CI, Cloudflare Workers Builds and every developer need the same supported Node.
- **Decision.** `engines.node` is `^22.22.2 || ^24.15.0 || >=26.0.0`, the intersection of what the
  dependencies support (`jsdom` 31.3 is the most restrictive entry; `react-router` 8 needs
  `>=22.22.0`, `wrangler` 4.173 `>=22.19.0`). `.nvmrc` pins `24` for CI parity and for Workers Builds,
  which reads it. `engine-strict` in `.npmrc` turns a mismatch into an install error.
- **Consequences.** Node 20 and odd-numbered releases are unsupported. Bump the range when a
  dependency's `engines` changes.
- **Status.** Accepted. **Reference.** PR #1; [deployment.md](deployment.md#4-nodejs-version).

### D-04 Exact dependency pins

- **Context.** Reproducible builds and reviewable upgrades.
- **Decision.** Every dependency is pinned to an exact version (`save-exact` in `.npmrc`); CI uses
  `npm ci`. One `overrides` entry pins `workbox-build`'s `glob` to 14.0.9 to clear four audit
  findings (reason and removal condition in [pwa.md](pwa.md#dependency-notes)).
- **Install-scripts notice.** npm 11.20 prints a notice after `npm ci` that three packages have
  install scripts not covered by `allowScripts`. Leave as is: `esbuild` and `workerd` ship prebuilt
  platform packages whose install scripts only verify them, and `fsevents` is macOS-only. Revisit if
  npm makes install scripts opt-in.
- **Consequences.** Upgrades are explicit commits; nothing drifts by itself.
- **Status.** Accepted. **Reference.** PR #1, PR #8.

### D-05 Project-local isolation policy

- **Context.** The project must be reproducible and leave a developer's machine alone.
- **Decision.** No global installs and no writes outside the project: the Supabase CLI runs through
  `scripts/supabase.mjs`, which sets `SUPABASE_HOME` to `.cache/supabase-home` and disables telemetry,
  the update notifier and the keyring; `scripts/preview-cf.mjs` redirects wrangler's `HOME`, XDG
  and temp folders into `.wrangler/`; Playwright's Chromium lives in `node_modules`
  (`PLAYWRIGHT_BROWSERS_PATH=0`); the shadcn CLI runs on demand with its cache in `.cache/`. Tooling
  state is git-ignored.
- **Consequences.** Wrapper scripts to maintain; a bare `supabase` or `wrangler` call bypasses the
  protection (documented as "never do this"). Windows would need extra redirects (noted in the
  script).
- **Status.** Accepted. **Reference.** PR #2, #3, #6; [supabase/README.md](../supabase/README.md),
  [visual-review.md](visual-review.md).

### D-06 Cloudflare Workers static assets, not Pages

- **Context.** Where to host a static SPA for free.
- **Decision.** An assets-only Worker built by Workers Builds (`wrangler.jsonc`, no `main`). Cloudflare
  now steers new projects to Workers, and Pages lives on `pages.dev` while Workers live on
  `workers.dev`, so switching later would change the origin and break installed PWAs, stored
  sessions and Supabase redirect URLs.
- **Consequences.** The `workers.dev` subdomain and the Worker name become part of the permanent
  address (open decision O-07). Preview URLs come from `wrangler preview`.
- **Status.** Accepted, not verified live. **Reference.** PR #2; [deployment.md](deployment.md).

### D-07 SPA fallback through `not_found_handling`

- **Context.** Refreshing `/progress` must load the app.
- **Decision.** `assets.not_found_handling: "single-page-application"` in `wrangler.jsonc`; no
  `_redirects` file (a catch-all could hijack real JS and CSS). `scripts/check-dist.mjs` fails if the
  setting drifts or a catch-all appears. Never switch it to `404-page`.
- **Consequences.** Missing files also return the shell (D-30).
- **Status.** Accepted. **Reference.** PR #2; [deployment.md](deployment.md#8-spa-routing-_redirects-and-_headers).

### D-08 `robots.txt` allows crawling, `X-Robots-Tag` says noindex

- **Context.** The app is private and must stay out of search results.
- **Decision.** `public/robots.txt` allows everything, and `public/_headers` sends
  `X-Robots-Tag: noindex, nofollow` on every response. A `Disallow` in `robots.txt` would stop
  crawlers from ever reading the noindex header, so a blocked URL could still be listed.
- **Consequences.** URLs are public but unindexed; real privacy is the application layer (and,
  optionally, Cloudflare Access).
- **Status.** Accepted. **Reference.** PR #2; [deployment.md](deployment.md#7-keeping-the-site-private).

### D-09 Publishable key, not the legacy anon key

- **Context.** Supabase is retiring the legacy `anon` and `service_role` JWT keys in favour of
  publishable and secret keys.
- **Decision.** The app accepts only `sb_publishable_...`. A JWT cannot be told from a
  `service_role` JWT by prefix, and one accepted format means one rule to check and document.
- **Consequences.** A pasted legacy anon key is reported as invalid.
- **Status.** Accepted. **Reference.** PR #6; [environment-setup.md](environment-setup.md).

### D-10 Registration model: an account is not a membership

- **Context.** The app is invitation-only; the wireframe has members join by proposal and vote.
- **Decision.** Signing up creates an identity and nothing more. Access to group data requires
  membership, granted by proposal and vote, and enforced by row level security. The UI guard is a
  convenience.
- **Consequences.** A signed-in non-member must get no group data from the API. The policies now
  exist in the core schema migration ([D-34](#d-34-database-foundation-single-group-row-level-security-no-edit-check-ins))
  and are tested; the migration was applied to the hosted project on 15 Dec 2026 (the post-apply
  checks matched), but the policies have not been exercised through the API yet. Self-registration stays open,
  and a new account sees nothing until it is admitted.
- **Status.** Accepted; implemented as a migration (PR #11), applied to the hosted project on 15 Dec 2026. **Reference.** PR #6, #7;
  [auth.md](auth.md), [product-notes.md](product-notes.md).

### D-11 No group or member name is hardcoded

- **Context.** The wireframe contains demo names and numbers.
- **Decision.** Group and member names, and every number, are data that arrives from the backend.
  Copy and tests use neutral placeholders; the wireframe itself is anonymized.
- **Status.** Accepted. **Reference.** PR #3; [product-notes.md](product-notes.md).

### D-12 Light theme only

- **Decision.** Only the light palette from the wireframe is defined; no theme provider or toggle.
  Dark mode later means a `.dark` block overriding the variables (steps in [design.md](design.md#light-only-and-adding-dark-mode-later)).
- **Consequences.** `sonner` is pinned to `theme="light"`; the PWA theme colour is the dark sidebar
  colour `#111318`.
- **Status.** Accepted. **Reference.** PR #4.

### D-13 Tailwind 4 with two breakpoints (641px and 901px)

- **Context.** The wireframe is desktop-first with `max-width: 640px` and `900px`; Tailwind is
  mobile-first.
- **Decision.** Tailwind CSS 4 (`@tailwindcss/vite`, no config file). Default breakpoints are
  removed; `sm` is 641px and `md` is 901px, one pixel above the wireframe thresholds.
- **Consequences.** Pasted code using `lg:`, `xl:` or `2xl:` silently produces no CSS.
- **Status.** Accepted. **Reference.** PR #4; [design.md](design.md).

### D-14 Hand-written shadcn-style components, CLI on demand

- **Decision.** UI primitives in `src/components/ui` are written by hand in the shadcn style, restyled
  to the wireframe on `radix-ui`. The shadcn CLI is not a dependency (it pulls about 170 packages);
  `components.json` exists so it can be run on demand with its cache inside `.cache/`.
- **Consequences.** More manual work per component; a smaller dependency tree.
- **Status.** Accepted. **Reference.** PR #4; [design.md](design.md#adding-a-shadcn-component).

### D-15 Self-hosted Inter

- **Decision.** `@fontsource-variable/inter` bundles the font; no third-party font requests. The PWA
  precaches only the Latin and Latin Extended subsets (D-28).
- **Status.** Accepted. **Reference.** PR #4, #8.

### D-16 Anonymized wireframe committed to the repository

- **Context.** UI work is judged against a wireframe; the repository is public.
- **Decision.** `docs/wireframes/the-mirror-wireframes.html` is an anonymized copy (placeholders for
  all names). The original lives outside the repository and is never committed.
- **Status.** Accepted. **Reference.** PR #3; [wireframes/README.md](wireframes/README.md).

### D-17 Screenshot tooling with a project-local Chromium

- **Decision.** `npm run screenshots` captures the wireframe and the app at several widths with
  Playwright, using a headless Chromium shell stored inside `node_modules` (about 213 MiB, installed
  by `npm run screenshots:install`). Local only: not in CI, no end-to-end tests. Screenshots are
  git-ignored because they may contain personal data.
- **Consequences.** A fresh `npm ci` removes the browser; reinstall it when needed.
- **Status.** Accepted. **Reference.** PR #3; [visual-review.md](visual-review.md).

### D-18 React Router 8 in data mode with layout routes

- **Decision.** `createBrowserRouter` with a route tree of layout routes (`RootLayout`, `PublicOnly`,
  `RequireAuth`, `AppShell`) and lazy page modules (`lazy: () => import(...)`, each exporting
  `Component`). Titles come from `handle.title`. `/design` is registered only in development builds.
- **Consequences.** Guards are layout routes without a path, so they wrap many pages in one place.
- **Status.** Accepted. **Reference.** PR #5; [architecture.md](architecture.md#route-tree).

### D-19 Supabase CLI 3.x as a dev dependency

- **Context.** The CLI is needed for `db:types` and, later, migrations.
- **Decision.** `supabase` 3.6 is a devDependency, run only through `npm run supabase -- <args>` (D-05).
  Version 3 uses `supabase/config.jsonc` (not `config.toml`) and `gen types --remote=<ref>` (not
  `--project-id`). Its platform binary is about 120 MB on macOS arm64 (about 145 MB on Linux x64, which is what CI
  and Workers Builds download) and every `npm ci` downloads it,
  including CI and Workers Builds.
- **Consequences.** Slower, larger installs. Whether to keep it is open decision O-03.
- **Status.** Accepted, under review. **Reference.** PR #6; [environment-setup.md](environment-setup.md#about-the-cli).

### D-20 Environment validation without dependencies, plus a build guard

- **Decision.** `src/config/env-validation.ts` is pure and dependency-free, shared by the app and by
  `vite.config.ts`. The build plugin fails `dev`, `build` and tests if any `VITE_*` value is an
  `sb_secret_` key or a `service_role` JWT (Workers Builds only runs `npm run build`, so this is the
  guard that protects deployments). `check:dist` scans `dist/` as a second line. Messages name
  variables, never values. Missing or malformed values do not throw: they produce a "not
  configured" state (D-22 shows it in the UI).
- **Consequences.** Misconfiguration is visible, not fatal; a pasted secret stops the build.
- **Status.** Accepted. **Reference.** PR #6; [environment-setup.md](environment-setup.md).

### D-21 `zod` only in the forms chunk, supabase-js in its own chunk

- **Context.** Keep the initial bundle small.
- **Decision.** Forms (react-hook-form, zod, resolvers) are reachable only through the feature's
  `forms.ts` entry, imported by the lazy login and register routes. `@supabase/*` gets a dedicated
  `vendor-supabase` chunk (`vite.config.ts`). The ESLint rules also make `forms.ts` the only
  non-index entry a feature may expose.
- **Consequences.** Initial load pays for supabase-js (it is imported by the auth service) but not for
  forms; sizes are in [verification.md](verification.md#bundle-sizes).
- **Status.** Accepted. **Reference.** PR #6, #7.

### D-22 `AuthService` interface, provider driven only by `onAuthStateChange`

- **Decision.** The UI depends on an `AuthService` interface; the Supabase implementation and an inert
  "unconfigured" implementation sit behind it. `AuthProvider` has no separate "get session" call; the
  first `INITIAL` event moves `loading` to a real state, so guards never redirect early. Callbacks stay
  synchronous (supabase-js holds a lock while running them). The query cache is cleared on sign-out
  and when the user changes. No Supabase type leaves the services.
- **Consequences.** Tests use a `FakeAuthService`, never Supabase.
- **Status.** Accepted. **Reference.** PR #7; [auth.md](auth.md).

### D-23 PKCE and the cross-device confirmation caveat

- **Decision.** supabase-js runs the PKCE flow. The confirmation link needs a verifier stored in the
  browser that started sign-up, so on another device it cannot complete; the person lands on
  `/login?verified=1`, sees a note, and signs in with their password. Tradeoff accepted for the
  protection against stolen or forwarded links.
- **Status.** Accepted, not verified live. **Reference.** PR #7; [auth.md](auth.md#security-notes).

### D-24 No account enumeration

- **Decision.** Every credential failure at sign-in produces one sentence (except unconfirmed email,
  which Supabase reports only after the password was checked), and an already-registered address at
  sign-up gets the same "check your email" result. Error text always comes from our own copy.
- **Consequences.** With email confirmation off (development) the "check your email" message is a
  small fib; production keeps confirmation on.
- **Status.** Accepted. **Reference.** PR #7; [auth.md](auth.md#errors-and-user-enumeration).

### D-25 `next` sanitiser

- **Decision.** The `next` redirect parameter is attacker-controlled, so `safeNext` accepts only
  same-origin in-app paths: it rejects schemes, `//`, backslashes and control characters, decodes
  repeatedly, resolves dot segments, refuses the auth pages (loops), caps the length and re-validates
  its own output. `next` is only ever used as a router path.
- **Status.** Accepted (hardened after review). **Reference.** PR #7; `src/lib/safe-next.ts`.

### D-26 Passwords: 8 characters minimum, 72 bytes maximum

- **Decision.** Minimum 8 characters, maximum 72 **bytes**: bcrypt ignores everything past byte 72, so
  counting bytes rejects a multi-byte password instead of silently truncating it. Passwords are
  never trimmed and not re-validated at sign-in. The project's dashboard minimum should match.
- **Status.** Accepted. **Reference.** PR #7; [auth.md](auth.md#passwords).

### D-27 One error type (`AppError`) and TanStack Query defaults

- **Decision.** Services translate everything into `AppError` with a code and user-safe copy; raw
  server text is kept in `cause` and never shown. The query client retries once, only for
  failures that might be temporary, with a 30 s stale time. Query keys come from one factory per
  feature.
- **Status.** Accepted. **Reference.** PR #6; [architecture.md](architecture.md#error-handling).

### D-28 PWA: prompt-mode updates, no runtime caching, precache scope

- **Decision.** `vite-plugin-pwa` with `generateSW` and `registerType: 'prompt'`: a new worker waits
  and a toast with a Reload button applies it (no `skipWaiting` or `clientsClaim`, so a tab never
  changes version underneath someone). **No runtime caching at all**: Supabase traffic and `?code=`
  callbacks always reach the network, and `check:dist` fails if `sw.js` gains a runtime route, a
  default or catch handler, or a Supabase URL. The precache covers the shell, every lazy route chunk,
  icons, the manifest and only the Latin and Latin Extended Inter subsets. The worker is production
  only. `start_url` is `/home`.
- **Consequences.** Offline you get the shell and the offline banner, not data. Reload reloads every
  open tab (see Known limitations). Push notifications will need `injectManifest`.
- **Status.** Accepted. **Reference.** PR #8; [pwa.md](pwa.md).

### D-29 Navigation fallback denylist is an explicit extension list

- **Decision.** The service worker serves the shell for navigations except under `/assets/` and for
  paths ending in a known static-file extension (`js`, `css`, `map`, `json`, `txt`, `xml`,
  `webmanifest`, `png`, `svg`, `ico`, `woff`, `woff2`), ignoring the query string. "Anything with a
  dot" was rejected so a future dotted route (`/u/jane.doe`) still works offline. The patterns live in
  `src/config/pwa-navigation.ts`, unit-tested and shared with `vite.config.ts`.
- **Status.** Accepted. **Reference.** PR #8.

### D-30 Stale chunks under Workers SPA mode: accept and mitigate

- **Context.** In SPA mode a missing hashed file returns the shell with `200 text/html` and the
  immutable cache header (checked locally with every `Sec-Fetch-*` and `Accept` variation).
- **Decision.** Accept it for now and mitigate: the `vite:preloadError` reload guard, the service
  worker's `/assets/` denylist and precache cleanup, and the update toast. A tiny Worker on misses
  is the recommended future fix (open decision O-05).
- **Consequences.** A rollback or revert commit can resurface a URL that a browser cached as HTML.
- **Status.** Accepted limitation; edge behaviour not verified live. **Reference.** PR #8;
  [pwa.md](pwa.md#deployed-behaviour-missing-assets-and-stale-chunks).

### D-31 GitHub workflow

- **Decision.** Recorded from the owner's repository settings, which live on GitHub and cannot be
  verified from the code: pull requests are authored through a GitHub App, merged **squash-only**,
  and `main` is protected by a ruleset that requires 1 approval, approval of the most recent push
  and linear history (recorded from the settings, not verifiable from code); the repository uses a personal identity only (no work
  account); the repository is **public**, which is why secrets, real names and personal data must
  stay out of it. CI is `.github/workflows/ci.yml` (Node from `.nvmrc`, `npm ci`, then lint,
  typecheck, format check, test, build, `check:dist`, `docs:check`).
- **Consequences.** Whether the ruleset marks the CI check as required is not verified (see
  [verification.md](verification.md#not-verified)).
- **Status.** Accepted. **Reference.** PR #1; README "Contributing".

### D-32 Documentation checks in CI

- **Decision.** `npm run docs:check` verifies relative links and anchors in the README and `docs/`,
  that the README scripts table and `package.json` list the same scripts, and that no absolute
  home-directory path appears. It scans the README, `supabase/README.md`, the pull request template
  and `docs/`, and runs in CI. It does not enforce identity or privacy rules (who or what may appear
  in the repository); those are enforced by review. Its known limitations are listed in the header
  comment of `scripts/check-docs.mjs`.
- **Status.** Accepted. **Reference.** PR #9; `scripts/check-docs.mjs`.

### D-33 Product decisions recorded (15 Dec 2026)

- **Context.** The wireframe is a prototype. On 15 Dec 2026 the owner made product decisions that
  change or replace parts of it: navigation, the Home layout, visibility, how data is entered,
  tone, notifications, peer ratings, consistency, the Ghost, the schedule, and the daily and weekly
  tracking rules.
- **Decision.** Record them, as stated by the owner, in the "Product decisions (15 Dec 2026)" section
  of [product-notes.md](product-notes.md#product-decisions-15-dec-2026). Where they and the
  wireframe disagree, the decisions win; the wireframe-derived notes stay, with superseded parts
  marked inline. In short:
  - Groups tab removed; Update takes Group's footer slot, the desktop sidebar also shows Update,
    and Update opens the composer. Home has a top row of the Leaderboard and the weekly summary, then the feed, and
    membership proposals and votes live in a card on Home.
  - All values are entered by hand; there is no fitness-tracker integration.
  - Roast tone for notifications, nudges and posts, always on (the roast frequency setting is
    removed); weekly summaries are generated by code from the metrics.
  - Members can see each other's metrics, photos and posts; email and private account details are
    never shown to members. Members cannot rate their own post.
  - Consistency is both a weekly score and a streak. Their definitions, the leaderboard ranking, the
    group-wide weekly report and the Sunday cut-off (11 PM IST then, 11:55 PM since [D-64](#d-64-check-ins-close-at-1155-pm-the-reminder-moves-to-11-pm-and-the-report-waits-for-them)) are in
    [Follow-up answers](product-notes.md#follow-up-answers-15-dec-2026).
  - Notifications are OS-level web push plus in-app, never email.
  - The Ghost is an admin user with a separate account and a different UI, not a separate space in
    the UI; its role must come from the database.
  - The schedule is in IST: the daily check-in at 10 PM, the weekly check-in on Monday
    at 8 AM and the weekly report on Sunday at 10 PM. (Superseded: the reminder is at 11 PM and the
    report at 11:55 PM, see [D-64](#d-64-check-ins-close-at-1155-pm-the-reminder-moves-to-11-pm-and-the-report-waits-for-them).) The daily rules and the weekly report contents
    are in [product-notes.md](product-notes.md#tracking-and-weekly-report-decisions).
- **Consequences, owner decisions.**
  - OS-level web push is in the first release, plus in-app, never email.
  - The scheduler is Supabase `pg_cron`, which uses UTC: 10 PM IST is 16:30 UTC and Monday 8 AM IST
    is Monday 02:30 UTC.
  - A daily GitHub Actions keep-alive is added together with the first database table.
  - The Ghost's role is read from the database, never from user metadata ([auth.md](auth.md#roles-what-must-never-come-from-user_metadata)).
- **Consequences, platform facts and existing repo notes (context, not decisions).**
  - On iPhone, web push works only for apps added to the Home Screen on iOS 16.4 or later,
    permission must come from a tap, every push must show a visible notification, and it can't show
    input fields, so the daily check-in is a notification that opens a form.
  - Push will need the `injectManifest` strategy noted in [pwa.md](pwa.md#will-matter-later).
  - Free Supabase projects pause after a week of low activity, and paused projects don't run
    scheduled jobs; the keep-alive above is the mitigation.
- **Status.** Accepted as product intent; nothing in this entry is implemented. **Reference.**
  [product-notes.md](product-notes.md#product-decisions-15-dec-2026).

### D-34 Database foundation: single group, row level security, no-edit check-ins

- **Context.** Step 1 of the agreed build order for turning the foundation into the product. The product
  decisions ([D-33](#d-33-product-decisions-recorded-15-dec-2026), and the same-day decisions listed
  in [product-notes.md](product-notes.md#decisions-15-dec-2026-before-the-database)) fix the shape:
  one friend group, admission by proposal and vote or by the Ghost, a Ghost that only administers,
  daily and weekly check-ins that cannot be edited, reactions and comments.
- **Decision.** One migration, `supabase/migrations/20261215120000_core_schema.sql`
  ([database.md](database.md)):
  - **One group, no group table.** A row in `memberships` means "a member". `app_admins` lists the
    Ghost accounts and is written only by the owner with SQL. A trigger pair keeps an account from
    being both. `admin_admit_member` and `admin_remove_member` are the bootstrap path until proposals
    and votes exist.
  - **Deny by default.** RLS on every table; the API roles start with no privileges and each is
    granted explicitly, down to columns (clients cannot pick ids or timestamps, and cannot create a
    `checkin` post; a member cannot delete their own one either, only the admin can). `is_member()` and `is_admin()` are `security definer` with an empty
    `search_path`; policies use `(select auth.uid())`. A signed-in non-member reads only their own
    profile ([D-10](#d-10-registration-model-an-account-is-not-a-membership)). `anon` can call
    only `keep_alive()`.
  - **IST in the database.** `ist_today()` and `week_start()` define "today" and the Monday of the
    week; check-ins can only be inserted for today (IST) or the current IST week, once per day or
    week, and have no update or delete privilege for anyone. Blanks are stored as `null`.
  - **Check-ins reach the feed by trigger.** Saving a daily check-in creates its `checkin` post.
  - **Profiles table, no email.** A trigger on `auth.users` creates the profile from the trimmed
    display-name metadata, else the literal "Member" (never the email, because every member can read it;
    the app's in-memory fallback, shown only to the user, still uses the email prefix). Accounts that
    already exist when the migration is applied get their profile from a backfill in the same
    migration, with the same name rule
    ([O-06](#o-06-profiles-table-as-the-source-of-truth-for-the-display-name)). Text is trimmed with a
    regexp-based `clean_text()` that also removes Unicode spaces and zero-width characters.
  - **Private `post-photos` bucket** (5 MB, jpeg, png, webp) with objects under `<user id>/`.
  - **Keep-alive.** `keep_alive()` plus `.github/workflows/keep-alive.yml`, daily, using two
    repository secrets that the owner adds.
  - **Tests without Docker.** The policies are tested with PGlite and a small Supabase shim in
    `supabase/tests/`, run by `npm test`. `database.types.ts` is written by hand in the generated
    shape so `npm run db:types` can replace it later.
- **Consequences.**
  - Later tables (proposals and votes, ratings, notifications, the weekly report) arrive as new
    migrations with their own tests, and must follow the same deny-by-default rules.
  - The weekly report publishes at 11 PM IST on Sunday, which is 17:30 UTC (11:55 PM IST, 18:25 UTC, since D-64); the scheduler is
    `pg_cron` in a later step.
  - Deleting a post does not delete its photo file yet; the code that deletes posts must do both.
  - A removed member's old posts stay visible to members.
  - The migration is not idempotent. The owner applied it (and the backfill, PR #12) to the hosted
    project on 15 Dec 2026 and the post-apply checks matched; the Ghost account and the first admitted
    members are not set up yet, and generating the types is still optional and not done
    ([database.md](database.md#applying-the-migration-the-owner-does-this)).
  - The emoji set, enums and ranges are constraints, so changing them is a migration.
- **Status.** Accepted; applied to the hosted project on 15 Dec 2026 (post-apply checks matched), the rest
  not verified live ([database.md](database.md#not-verified)). **Reference.** PR #11, #12;
  [database.md](database.md).

### D-35 Membership by proposal and vote

- **Context.** [D-33](#d-33-product-decisions-recorded-15-dec-2026) and the same-day decisions fix the join
  flow: a person signs up and waits, a member proposes them, members vote, and the Ghost can also admit
  directly. The owner decided the details below; two things were not decided and are marked as judgement calls.
- **Decision.** Migration `supabase/migrations/20261215150000_membership_votes.sql`
  ([database.md](database.md#membership-by-proposal-and-vote)):
  - Tables `membership_proposals` (readable by members and the Ghost, no client writes) and
    `proposal_votes` (no client access at all). Every change goes through `security definer` functions:
    `waiting_accounts()`, `propose_member()`, `vote_on_proposal()` and `membership_proposal_list()`.
  - **Individual votes are secret.** No client, member or Ghost, can read who voted how: `proposal_votes`
    has no `select` privilege and no policy. Members and the Ghost see only the yes and no counts, and a
    member also sees their own vote. This is our reading of "a vote"; the owner can revisit it (for
    example to make votes visible) with a new migration that grants read on `proposal_votes`.
  - If the candidate becomes an admin while a proposal is open, the next vote closes the proposal as
    rejected (no membership, no error), so it cannot stay stuck as pending.
  - A member proposes a waiting account (a profile with no membership that is not an admin) by picking its
    display name. Members see names and the time each account signed up, never emails. The owner chose
    showing the signup time so members can spot unfamiliar sign-ups. Only current members vote, one vote each. The Ghost does
    not vote and keeps `admin_admit_member` and `admin_remove_member`.
  - The vote function locks the proposal, decides in the same transaction, and inserts the membership when
    approved, so nobody is admitted twice.
  - **Judgement call 1: a vote can be changed until the proposal is decided.** The owner did not say whether
    votes are final. Changing is allowed while pending, because a member may learn something new; after the
    decision nothing changes.
  - **Judgement call 2: the exact rule.** Approved when `yes * 2 > members`; rejected when
    `no * 2 >= members`, with `members` the current member count and only current members' votes counted.
    The owner fixed "more than half yes admits"; the rejection side and the tie handling are ours. With two
    members, one no rejects, because yes can no longer win. With one member, that member's vote decides.
  - The Home card replaces the placeholder: waiting names with Propose (members) or Admit (the Ghost),
    proposals with yes and no counts and the caller's vote, recent decisions, and for the Ghost a member list
    with Remove (asks to confirm).
- **Consequences.**
  - A rejected person can be proposed again; only one proposal per person can be open at a time.
  - Admitting someone by any route closes their pending proposal (a trigger).
  - Removing a member can change the counts of open proposals; they are re-checked on the next vote.
  - The migration is not applied to the hosted project yet; the owner applies it.
  - No notification for a new proposal yet (a later step, see [product-notes.md](product-notes.md#decisions-15-dec-2026-before-the-database)).
- **Status.** Accepted; tested on PGlite and with fake services in the UI, not applied to the hosted
  project and not verified live. **Reference.** [database.md](database.md#membership-by-proposal-and-vote),
  [product-notes.md](product-notes.md#membership).

## Known limitations

- **Missing assets return the app shell** (`200 text/html`, immutable) under Workers SPA mode, which
  can poison a browser's HTTP cache for a URL that a rollback or revert later re-creates (D-30).
- **The Content-Security-Policy keeps `style-src 'unsafe-inline'`** for the inline styles that sonner
  and Radix inject (D-49). Scripts get no such allowance.
- **Tapping Reload reloads every open tab**, so unsaved composer drafts will have to be persisted
  before a composer ships.
- **Offline is shell only.** No data, no queued writes, no background sync, no push.
  `navigator.onLine` can say "online" on a dead connection; the banner is a hint.
- **Session lives in `localStorage`**, so an XSS bug would expose tokens (standard for a static SPA).
- **Email confirmation on another device does not sign you in** (PKCE, D-23).
- **`/ghost` has no role logic.** It is a guarded visual placeholder; the real check belongs in the
  database.
- **No password reset.** The schema and its RLS policies exist as a migration that was applied to the hosted project on 15 Dec 2026, and no screen uses them yet ([D-34](#d-34-database-foundation-single-group-row-level-security-no-edit-check-ins)).
- **Tailwind's source detection depends on `.gitignore`**, so a build from a folder that is not a git checkout is much larger (O-12).
- **Almost nothing was exercised against a real Supabase project, and nothing against a real Cloudflare
  deployment.** The one exception is the core schema migration, which the owner applied to the hosted
  project on 15 Dec 2026 (post-apply checks matched); see [database.md](database.md#not-verified).

## Open decisions for the owner

Each item lists options and a recommendation. Nothing here has been changed in the code.

### D-36 One-year retention, sleep rule, roast copy and the remaining features

- **Context.** The owner asked for: at least ten roast lines for each kind of notification, picked at
  random; a louder roast; any number of sleep hours, with a day a hit only at 7 hours or more; the
  remaining features built; and a rule that history is not kept for more than a year.
- **Decision.**
  - **Retention:** history older than one year (IST) is deleted every night by
    `purge_expired_history`, migration `20261216100000_history_and_alerts.sql`. Members, profiles, admins
    and preferences are kept. See [database.md](database.md#retention-one-year-of-history).
  - **Sleep:** any zero or positive number of hours is accepted (the column holds up to 99.99). A day is a
    hit at 7 hours or more, and a blank or lower number is a miss. This matches the targets already in
    the weekly report and Progress; only the 24-hour cap is removed.
  - **Roast copy:** eleven lines for each kind, one picked at random per notification and kept for that
    notification. Playful humiliation, never about anyone's body shape.
  - **Remaining features:** a rating notification and a weekly report notification (both by trigger), a
    link from the waiting list to the post, the check-in history and past weeks on Progress, password
    reset by email, one "Add baseline" control on Progress, the Ghost delete removing the photo, one retry
    before "Photo unavailable", and the greeting using the name saved on Profile.
- **Consequences.**
  - Photo files of expired posts stay in the `post-photos` bucket (an open item: a Storage API cleanup).
  - A streak counts back only to the oldest kept week, so a run longer than a year restarts its count.
  - Web push is not built. It needs VAPID keys and an Edge Function, both owner steps.
  - Two items were left open: batching the peer-rating reads, and a week-in-progress card on Home (the
    Progress screen already shows this week's targets).
- **Status.** Accepted. **Reference.** `docs/database.md` (Retention), `src/features/notifications/copy.ts`,
  `supabase/tests/history.test.mjs`.

### D-37 Photo cleanup by a queue and a daily Edge Function, and batched rating reads

- **Context.** The one-year rule (D-36) left photo files in the `post-photos` bucket, because the
  database cannot call the Storage API. Each Showing Off post also made its own rating read, so a page
  of posts made one request per post.
- **Decision.**
  - **Queue:** migration `20261216120000_photo_cleanup.sql` records every deleted post's photo path in
    `photo_removals`, from an after-delete trigger. Clients cannot read or write it.
  - **Removal:** the `cleanup-photos` Edge Function removes the queued files in batches of 500 and forgets
    them once removed. It is called daily by `.github/workflows/photo-cleanup.yml` with a shared secret
    (`x-cleanup-secret`), and deployed with `--no-verify-jwt`. It refuses every call when no secret is set.
    Edge Functions are free up to 500,000 invocations a month.
  - **Ratings:** the feed reads every Showing Off post on the page in one `post_ratings_for` call, and
    stores each answer under the post's own key. The rating panels wait for that read to settle, so they
    do not ask again. If the batch fails, each panel reads its own post as before.
  - **Home:** a "This week" card shows the caller's own targets, from the same data as Progress.
- **Consequences.**
  - Photos are removed within about a day of the post being deleted; a failed run is tried again.
  - Owner steps: apply the migration, set `CLEANUP_SECRET` on the function and in GitHub, and deploy the
    function (see [database.md](database.md#photo-cleanup)).
  - Review: the migration, the function, the workflow and the batching were reviewed by a subagent on
    `claude-sonnet-5-5-high`, as the owner asked. No blockers. Its should-fix items are done: removals and
    deletes in groups of 100 in queue order, the rated post alone is read again after a rating, an
    in-flight batch is cancelled and does not overwrite fresher answers, and the service role gets only
    select and delete. Still open: orphans from before the queue (documented), and a cap on
    `post_ratings_for` input size, which needs a new migration.
- **Status.** Accepted. **Reference.** `supabase/functions/cleanup-photos/`,
  `supabase/migrations/20261216120000_photo_cleanup.sql`, `src/features/ratings/hooks/use-ratings.ts`.

### D-38 Phone notifications by web push, a database trigger and an Edge Function

- **Context.** The product notes put OS-level web push in the first release, after in-app notifications
  (D-36). Web push needs a server to hold a private key and to encrypt each message, which the browser
  cannot do, and iPhone allows it only for apps added to the Home Screen.
- **Decision.**
  - **Delivery:** an after-insert trigger on `notifications` calls the `send-push` Edge Function through
    `pg_net`. The notification row is the source of truth. The push is best effort, and a failure does
    not roll back the row.
  - **Subscriptions:** `push_subscriptions` holds one row per browser endpoint. No client can read it. A
    member saves through `save_push_subscription` and removes through `remove_push_subscription`. An
    endpoint is unique, so a browser that signs in as someone else moves to that person.
  - **Function:** `send-push` does the Web Push encryption (RFC 8291 and 8188, `aes128gcm`) and the VAPID
    token (ES256) with WebCrypto only, so it needs no npm package. It sends one fixed, neutral line per kind
    and removes subscriptions the push service reports as gone.
  - **Configuration:** the trigger reads the function URL and a shared secret from Vault. The function
    checks the secret in constant time (`x-push-secret`) and is deployed with `--no-verify-jwt`. Its keys
    and subject are function secrets. The public VAPID key is the only web push value in the app
    (`VITE_VAPID_PUBLIC_KEY`), and the build fails if the value does not look like a public key.
  - **Service worker:** `push` and `notificationclick` live in `public/push-sw.js`, imported by the
    generated worker through `workbox.importScripts`. This keeps `generateSW`, the precache and the rules
    in [pwa.md](pwa.md) unchanged.
  - **iPhone:** push is offered only to The Mirror added to the Home Screen. The permission prompt appears
    only after a tap.
- **Judgement calls** (the owner can reverse each one).
  - The phone text names no one and has no roast copy, because lock screens show it to anyone nearby.
  - Delivery is at most once. A failed push is not queued or retried.
  - The two switches also control phone notifications. There is no separate phone switch.
  - A member can have ten browsers. The eleventh is refused, and one browser's push does not wait for
    another's (each device is tried on its own, with a ten-second timeout, and redirects are not followed).
  - Tapping a notification focuses an open app and does not navigate it, so an unsaved draft is never lost.
  - A browser still subscribed after its person signed out is moved to whoever uses it next, because
    the section saves the subscription again when it loads for a member.
- **Consequences.**
  - Nothing is live until the owner applies the migration, sets the Vault secrets and the function secrets,
    deploys `send-push`, and sets `VITE_VAPID_PUBLIC_KEY` in Cloudflare (see
    [database.md](database.md#web-push-phone-notifications)).
  - `database.types.ts` was edited by hand for the two functions. Run `npm run db:types` after the
    migration is applied.
  - The encryption and the token were checked against independent implementations (`http_ece` and Node's
    crypto). Delivery to a real phone has not been tested yet.
- **Status.** Built on `feat/web-push`; pending the owner's steps and a phone test.
  **Reference.** `supabase/migrations/20261216130000_web_push.sql`, `supabase/functions/send-push/`,
  `src/features/notifications/push/`, `public/push-sw.js`.

### D-39 The paper-and-ink redesign

- **Context.** The first design was a dashboard-like indigo wireframe. The owner asked for a premium,
  mobile-first, editorial look and feel: quiet, warm and fluid, with the feed as the visual centre. The
  full result is in [design.md](design.md).
- **Decision.**
  - **Look.** A paper-and-ink palette, Newsreader (serif) for headings, greetings and big numbers and
    Inter (sans) for controls, a "reflection" logo mark, soft shadows and tonal panels instead of borders,
    no gradients, rings, count-up or confetti, motion of 150 to 220ms, all of it off with reduced motion.
  - **Shell.** A dark 220px sidebar from 901px; below that a compact header and a floating dark pill
    navigation (Home, Progress, Update, Profile). The four items have equal weight: Update is not a
    button or a call to action.
  - **Home.** Greeting beside tonight's check-in (a dark soft surface with one button and a form in a
    sheet), the week's progress beside a condensed leaderboard, a line about the circle only when
    something needs the viewer, then the feed.
  - **Feed.** Photo posts share one outer size and text-only posts are half that (see D-40, which changed
    this). A photo is a portrait-friendly crop that opens fullscreen on tap; a text-only post is a large quote on a colour field. Reactions open in a popover and comments,
    peer ratings and delete open in a sheet, so cards never expand. Every post carries a quiet audience line.
  - **Pages.** Progress, Update (Update, Showing Off and Metrics as pills, with a live preview) and Profile
    (identity, invite, account) were rebuilt as the brief describes.
- **Judgement calls** (the owner can reverse each one).
  - **Body metrics are private, and the database now says so.** The old weekly report showed every
    member's weight, waist and body-fat changes to the group. The new design never shows them, and the
    database function `weekly_report_body` now returns only the caller's own row (migration
    `20261216140000_weekly_body_own_only.sql`). The leaderboard ranks consistency only.
  - **Muted text and clay text are darker than the brief** (`#5f665f` instead of `#747b75`; clay as text
    `#8a5646`), because the brief's tones fail WCAG AA at small sizes. The brief's tones remain for
    decoration.
  - **Brass appears only on ink.**
  - **Notification settings moved behind the bell,** and the circle (people at the door, votes) moved from
    a Home card to a notice and a sheet, so Profile can stay simple. Nothing was removed from the product.
  - **"Yesterday is still waiting" reads "Yesterday was not logged. Today still counts."** because the
    database accepts a check-in for today only, so yesterday cannot be filled in later.
  - **There is no username and no photo upload for the profile photo,** because the database has neither;
    the profile shows initials and the name. An audience selector is not offered either: every post is
    visible to the whole circle, and the label says so.
  - **Card heights are minimums.** Posts are the same size at normal text, and grow rather than clip when
    text is larger.
  - **A second serif font** adds two Latin files to the precache (see [pwa.md](pwa.md)).
- **Consequences.**
  - The owner must run `20261216140000_weekly_body_own_only.sql` on the hosted database.
  - The roast copy approved earlier (D-36) was not changed. Two groups of lines go further than the new
    tone rule ("never bodies, appearance or missing body data"): the Monday weigh-in reminders, and a few
    rating notifications that joke about hair, face or grooming. They are the owner's to rewrite.
  - Peer ratings of Showing Off posts (including the averages by appearance category) are still visible to
    the circle. That is a product feature from before the redesign; the owner may want the averages shown
    to the author only.
  - A dev-only preview harness (`/preview.html`) now exists for visual review ([visual-review.md](visual-review.md)).
- **Status.** Built on `feat/redesign`.

### D-40 Feed speed: smaller photos, reused photo links, a cached first screen

- **Context.** The app felt slow on a cold open with a handful of members and two posts. The cost was
  round trips and large files, not the database: each Home read waited for the access check, then the
  posts, then one photo link per post, and photos were stored at phone size. Reacting also reloaded the
  whole feed and disabled every reaction button while it did.
- **Decision.**
  - **Photos are resized in the browser before upload** (longest side 1600 px, WebP or JPEG, metadata
    removed). The original never leaves the device.
  - **Photo links last an hour and are reused** until ten minutes before they expire, cached per person
    in memory. Every photo on a page is signed in one request. A photo that fails to load forgets its link
    and the feed is read again, once per post, so the next link is new.
  - **Reactions show at once** and are sent one after another per post. When the last reaction in a burst
    has settled, the feed is read again once, so the counts come from the database even when a read
    overlapped the taps. Nothing else waits. (A first version read the feed only on failure; that could
    leave a count wrong, so it was changed.)
  - **The first screen can come from the device.** Access, the feed's posts, this week's own check-ins and
    the latest report are kept in `localStorage` for up to 24 hours. Body check-ins, notifications, ratings,
    comments and the circle are never kept there. The copy is removed on sign-out, when nobody is signed in
    (including a session that expired while the app was closed), when a different person signs in, and
    when the database says a member may no longer enter.
  - **Text-only posts are half as tall** (236px, 240px from 641px), with the quote clamped to two lines
    and top-aligned, so its second line clears the lower surface. Checked at 320, 375 and 1280 px.
    Photo posts are unchanged.
  - **Photos are picked up to 25 MB** and shrunk before upload. The shrunk copy must fit the 5 MB stored limit,
    or the upload is refused with a safe message.
- **Judgement calls** (the owner can reverse each one).
  - **The device keeps a copy of Home's own data**, so a shared phone shows the last person's Home until
    sign-out or the next load. It is cleared on sign-out and when a different person signs in, and it
    expires after a day. Body metrics stay out of it.
  - **A member who was removed can still see the last copy on their own device, offline, for up to a day.**
    The copy is removed as soon as the database says no, which needs the device to be online. The access
    gate keeps the last known answer when a check fails (as it always has), so an offline restart shows the
    copy until the device is back online. Accepted: the copy holds only what that person could already see.
  - **Photo links are valid for an hour, not five minutes**, and they are kept inside the copy of the feed so
    the photos show at once. A link is still a bearer link, so anyone who has it can see the photo for that
    hour, and the copy is removed on sign-out.
  - **Text-only cards clamp the quote**, so the sheet holds the whole text.
- **Not done.** The feed still reads reactions, comments and their counts as rows, and access is still two
  calls. A single database function for the page, or a count view, would cut further round trips, but it
  needs a migration applied to the hosted project. The Supabase region is a separate decision.
- **Status.** Built on `perf/feed-and-caching`.

### D-41 New posts notify the group

- **Context.** The Activity switch promises "Group posts and milestones", but no event wrote a notification
  for a new post, so a member who posted told nobody and nobody was told. Phone notifications were also
  not reaching anyone (see the notes in [database.md](database.md#web-push-phone-notifications)).
- **Decision.**
  - **A new notification kind, `post`.** When someone posts to the group, every other current member with
    Activity notifications on gets one row for that post. The author gets none. Showing Off posts count too.
  - **Phone delivery needs no new code path.** The existing `notifications_push` trigger sends every new row
    to the recipient's subscribed phones, so a `post` row is pushed the same way as the others.
  - **The copy was approved by the owner on 17 Dec 2026**, the eleven lines for `post`.
- **Judgement calls** (the owner can reverse each one).
  - **One row per post per member, not grouped.** Several posts in a day mean several notifications.
  - **Daily check-ins do not notify the group.** Only the daily reminder (10 PM then, 11 PM since D-64) does, to members who have not
    checked in. The owner chose this over also telling the group when someone checks in.
    **Reversed by the owner: see [D-50](#d-50-check-in-posts-notify-the-group).**
- **Reference.** `supabase/migrations/20261216150000_post_notifications.sql`, the `new posts` tests in
  `supabase/tests/notifications.test.mjs`, and [features/notifications.md](features/notifications.md).

### D-42 The check-in post says what was logged, with a wins and losses line

- **Context.** A check-in post had an empty body, so the feed showed only "Daily check-in" and there was
  nothing for the group to comment on or react to.
- **Decision.**
  - **The post carries the check-in, written by the database when it is saved.** Two lines: what was
    logged (`Sleep 7.5h · Worked out · 8.5K steps`, a blank reads "not logged"), then one sentence on the
    wins and losses. Wins are appreciative, losses are a roast. The text is never changed after saving.
  - **The targets are the weekly ones** (see [weekly-report.md](features/weekly-report.md)): sleep 7 hours or more,
    workout yes, steps 8K or more. A blank counts as a miss, as everywhere else.
  - **The closing line is picked from the check-in's id,** so one check-in always reads the same way.
  - **Body metrics stay out.** Sleep, workout and steps are the daily check-in, not the weekly body numbers.
- **Judgement calls** (the owner can reverse each one).
  - **The wording is a first draft,** written at the owner's request. The clauses and the closing lines are
    in `supabase/migrations/20261216160000_checkin_post_summary.sql` (`checkin_summary`) and can be changed
    there, and the existing posts keep their text until that change is made.
  - **Existing check-in posts were given their text** by the migration, from the check-in they came from.
  - **The card shows the whole line, not two lines of it,** so a check-in card grows taller than a text card.
- **Reference.** `supabase/migrations/20261216160000_checkin_post_summary.sql`,
  `supabase/tests/checkin-post.test.mjs`, `src/features/feed/checkin-body.ts`, and [features/feed.md](features/feed.md).

### D-43 Phone push waits 30 seconds, and every run is logged

- **Context.** Phone pushes were not arriving. The trigger gave the `send-push` function 5 seconds. A cold
  start takes about 2.5 seconds and the push services add more, so the wait ran out. `pg_net` then records
  only a timeout, nothing retries it, and the function's logs show nothing, because it logged nothing on a
  successful run either.
- **Decision.**
  - **The trigger waits 30 seconds** (`supabase/migrations/20261225000000_push_timeout.sql`). The body,
    the secret and the failure rule (a push that cannot be queued never stops the notification) are
    unchanged.
  - **Every run logs one line**: the counts and the time taken, as `send-push {...}`. No notification,
    device or endpoint detail, so the endpoint stays a secret.
- **Judgement calls.** The function still answers after the sends, rather than answering at once and
  finishing in the background. That is simpler, and 30 seconds covers the cold start and the sends.
- **Reference.** `supabase/functions/send-push/index.ts`, [database.md](database.md#web-push-phone-notifications).

### D-44 Body metrics are readable by their owner only

- **Context.** Weight, waist and body fat are the most private numbers in the app. The product rule is that
  they never leave their owner: not in the feed, the leaderboard, the weekly report or a notification, and
  not for another member or the Ghost. The `body_checkins` read policy still let every member and the Ghost
  read every row, so only the screens, not the database, kept the rule.
- **Decision.** The read policy is own rows only (`user_id = auth.uid()`), by a new migration. The
  weekly report reads the caller's own body numbers through `weekly_report_body` (already own-only,
  `20261216140000_weekly_body_own_only.sql`), so it is unaffected.
- **Judgement calls.** The Ghost cannot read body rows either, even to help. A member who leaves the
  group keeps reading their own rows. The old test that said members could read each other's rows now
  says the opposite, and new tests show another member, the Ghost and a stranger reading zero rows.
- **Reference.** `supabase/migrations/20261226010000_body_checkins_own_only.sql`,
  [database.md](database.md#access-and-security-migrations).

### D-45 Only confirmed emails can wait or be admitted

- **Context.** Anyone could register with an address they do not own and appear on the waiting list. A
  member might then propose them, and a stranger would be in the group.
- **Decision.**
  - **One rule, one function.** `public.waiting_account_ids()` returns the accounts with a confirmed
    email, a profile, no membership and no admin row. It returns ids only and no client may call it.
    `waiting_accounts()`, `propose_member()` and `admin_admit_member()` use it, and so must any later
    count or list of waiting people.
  - **Open proposals** for accounts that do not pass the rule are closed as rejected by the migration.
  - **Local config** (`supabase/config.jsonc`): confirm email on, minimum password length 8, secure
    password change on. The hosted project is changed by hand; the owner checklist is in
    [deployment.md](deployment.md#owner-checklist-supabase-auth-settings-for-the-hosted-project).
- **Judgement calls.** Turning sign-ups off once all four friends have joined is suggested, not required.
  An account that never confirms simply never shows up; nothing tells the person why beyond "check your email".
- **Reference.** `supabase/migrations/20261226010100_confirmed_waiting_list.sql`,
  `supabase/tests/access-security.test.mjs`, [auth.md](auth.md#the-waiting-list-needs-a-confirmed-email).

### D-46 The Ghost dashboard and the admin log

- **Context.** The Ghost could list members and posts but not see who had gone quiet, could not repair a
  weekly report that was missed (the cron did not run, or the group was empty), and left no trace of what
  it had done.
- **Decision.**
  - **`ghost_member_overview()`** returns, per member: last post, last check-in day, check-in days in the
    last 14, whether notifications are on and whether phone push is set up. Counts, dates and two booleans:
    no body data, no endpoint, no email. Admin only.
  - **`admin_publish_missed_report(week)`** is a thin admin wrapper around `publish_weekly_report(week)`,
    which stores a week once and does nothing the second time, so pressing it twice is harmless. Only a
    finished week is accepted, and `ghost_missed_report_weeks()` lists the candidates.
  - **`admin_actions`** records admit, remove, post deletes by the Ghost and report publishing: actor,
    action, a text target (a name, "post by …" or "week of …") and the time. The admin functions and a post-delete trigger write it;
    only the Ghost reads it, and no client can write to it.
- **Judgement calls.**
  - **A late report notifies the group** like an on-time one and uses today's members.
  - **The log is not purged** with the one-year history; it is a handful of lines.
  - **`notifications_on` couples to the notification preference columns** (`activity`, `nudges`); if
    preferences change shape, that function changes with them.
- **Reference.** `supabase/migrations/20261226010200_ghost_dashboard.sql`,
  `supabase/tests/ghost-dashboard.test.mjs`, [features/profile-ghost.md](features/profile-ghost.md).

### D-47 Confirm before propose and admit, and show the votes needed

- **Context.** One tap on Propose or Admit changes who is in the group. Members also could not tell how many
  yes votes were needed.
- **Decision.** Propose and Admit ask first (the same Confirm and Cancel the Ghost already used for Remove,
  now a shared component), and an open proposal reads "Yes 2 · 3 needed · No 0". The number comes from
  the database (`membership_proposal_list().yes_needed`, `members / 2 + 1` by whole-number division, the rule the
  vote already uses), so the
  screen cannot disagree with the rule.
- **Reference.** `supabase/migrations/20261226010400_proposal_votes_needed.sql`,
  `src/components/common/ConfirmableAction.tsx`.

### D-48 One strict photo path everywhere

- **Context.** The path only had to start with the author's id, so names could nest folders, contain
  `..` or be anything. The cleanup function runs with the service role and removes whatever path is queued.
- **Decision.** A photo is exactly `<author uuid>/<lower-case uuid>.<webp|jpg|png>`. `is_photo_path()`
  checks it in the posts constraint and in the storage upload policy, and the cleanup function refuses
  (forgets, counts, never logs) any queued path that does not match or contains `..`. The client already
  generates names in that shape.
- **Judgement calls.** The posts constraint is `NOT VALID`: it applies to every new row without risking
  a failure on an old hand-written one. The owner can validate it later (database.md says how).
- **Reference.** `supabase/migrations/20261226010300_strict_photo_path.sql`,
  `supabase/functions/cleanup-photos/cleanup.ts`, `supabase/tests/photo-path-guard.test.mjs`.

### D-49 A Content-Security-Policy, reset only from a link, a late service worker

- **Context.** Three small hardening items that belong together: no CSP, a left-open session could open
  the password form, and the service worker's install competed with the first screen.
- **Decision.**
  - **CSP, enforced,** in `public/_headers`: scripts, worker, manifest and fonts from this origin;
    `connect-src` and `img-src` add `*.supabase.co`; `style-src` keeps `'unsafe-inline'` for Radix and
    Sonner. Checked with `npm run preview:cf` and Playwright: no violations. Zod's one `new Function`
    probe is switched off in `src/lib/zod-jitless.ts` (the first import of `src/main.tsx`) because the CSP would report it.
  - **Reset form only after a recovery link.** The `PASSWORD_RECOVERY` event marks the tab; without it a
    signed-in person is pointed to "Forgot password".
  - **The service worker registers after the window `load` event,** so the precache starts once the first
    screen is up. The update toast is unchanged.
- **Judgement calls.** If the recovery event were missed the person sees the "use the reset email" card and
  requests a new link, which fails safe.
- **Reference.** [deployment.md](deployment.md), [auth.md](auth.md), [pwa.md](pwa.md).

### D-50 Check-in posts notify the group

- **Context.** [D-41](#d-41-new-posts-notify-the-group) kept daily check-ins out of the group's notifications.
  The owner reversed that: "it will incite FOMO... that's the goal". Seeing that someone else already
  checked in is the push the app exists to give.
- **Decision.** A check-in post notifies the other members exactly as any post does (kind `post`, Activity
  switch, never the author). The trigger already behaved this way, so the behaviour is unchanged and now
  locked in by `supabase/tests/checkin-notifications.test.mjs`. The wording of the check-in post's
  notification is the `post` copy.
- **Status.** Supersedes the check-in line of D-41.
- **Reference.** [features/notifications.md](features/notifications.md#which-events-notify).

### D-51 One push request per statement, one tag per post, and one address per kind

- **Context.** The push trigger ran for every row, so a new post sent one request per member. A phone
  showed every repeat as a new banner, and tapping a banner always opened Home.
- **Decision.**
  - **A statement-level trigger** with a transition table sends one request with all the new ids (in
    chunks of 100). `send-push` accepts `{ "notification_ids": [...] }` and still the old
    `{ "notification_id": ... }`. Sends run in parallel (`Promise.allSettled`) and the VAPID signing key is
    imported once per run. The 30 second wait, the `x-push-secret` header and the log line are unchanged
    (D-43).
  - **Each push carries a tag**: `post-<post id>` for everything about one post, `proposal-<id>` for a
    proposal and its decision, otherwise the kind. A repeat replaces the banner instead of stacking.
  - **One address per kind**, in one pure function for each runtime (`pathFor` in the Edge Function,
    `notificationPath` in the app), kept equal by a test. A tap opens that address: an open window is
    focused and told to navigate with the router (no reload), otherwise a window is opened. Bell rows
    are tappable and do the same. The table is in [features/notifications.md](features/notifications.md#where-a-notification-opens).
  - **The bell folds unread `post` notifications** into one row ("3 new posts") when there are two or more.
- **Judgement calls.** The phone shows the app badge count where the browser supports it. The group row
  opens Home, because the posts are all there.
- **Status.** `send-push` must be deployed again for this to take effect.
- **Reference.** `supabase/migrations/20261226110000_push_hardening.sql`, `supabase/functions/send-push/`.

### D-52 Only the four push services, a pinned client library, and sign-out removes the device

- **Context.** A push endpoint is a URL the function calls with a server credential, so a hostile value
  would turn the function into a request forwarder. The Edge Functions also floated on a `supabase-js` major
  version, and a signed-out phone kept receiving the previous person's notifications.
- **Decision.**
  - **Endpoints must be https on Apple (`web.push.apple.com`), Google (`fcm.googleapis.com`), Mozilla
    (`*.push.services.mozilla.com`) or Microsoft (`*.notify.windows.com`).** Enforced by a check
    constraint, and again in `web-push.ts` before any request. Existing subscriptions on those hosts keep
    working; any other row is deleted by the migration.
  - **`supabase-js` is pinned to 2.120.0 in the Edge Functions**, the exact version the app uses. A test
    fails if they drift.
  - **Signing out first removes this device's subscription** (browser unsubscribe and the row), waiting at
    most 3 seconds, and never blocking the sign-out.
- **Judgement calls.** Only an explicit sign-out removes the device. A session that expires while the app
  is closed does not, and the next person to sign in on that phone must turn push on again.
- **Reference.** `20261226110000_push_hardening.sql`, `forget-this-device.ts`, `web-push.ts`.

### D-53 Limits on posts, comments and photos

- **Context.** Four friends, but the database is the boundary, and a script or a bug could flood the group
  with posts and notifications.
- **Decision.**
  - **About 20 posts and comments per person per 10 minutes** (a separate trigger on both tables,
    error code `RL429`). Check-in posts are not counted and are never refused.
  - **At most 10 photo posts per person per IST day** (`RL430`).
  - **Repeated comment notifications merge**: the same commenter, post, recipient and kind, while unread,
    update the existing row and send no second push.
  - **The app maps both codes to a friendly message** in `src/lib/errors.ts`. The post policies are
    unchanged.
- **Judgement calls.** The numbers are round figures chosen to be invisible to real use; they are two
  constants in the migration. The photo cap counts posts, so an upload whose post is never created is not
  counted.
- **Reference.** `supabase/migrations/20261226112000_abuse_limits.sql`.

### D-54 Thread replies and mentions

- **Context.** A comment only told the post's author. People who joined a conversation never heard that it
  went on, and there was no way to call someone in.
- **Decision.**
  - **`thread_reply`**: a comment notifies everyone who commented earlier on the post, except the
    commenter and the post's author (who gets `comment`).
  - **`mention`**: `comments.mention_ids uuid[]` (default empty), validated by a trigger: members only, not
    yourself, at most 5, duplicates dropped. Each mention gets a `mention` notification.
  - **One notification per person per comment**, in the order mention, then comment, then thread reply.
  - All three follow the Activity switch. The Feed PR builds the picker and writes `mention_ids`.
- **Reference.** `supabase/migrations/20261226111000_thread_notifications.sql`.

### D-55 Streak and comeback nudges

- **Decision.**
  - **`streak_risk`**: Friday and Saturday at 7 PM IST, to a member whose workout days or steps days this
    week are still below the weekly target (the same counting as the weekly report). At most once a day.
  - **`comeback`**: once, at 11 AM IST, after three days with no post and no check-in, and once per quiet
    stretch.
  - Both follow the Nudges switch and go only to the person concerned.
- **Judgement calls.** Streak risk fires whenever a target is still short, whether or not it can still be
  reached that week.
- **Reference.** `supabase/migrations/20261226113000_nudges_and_pokes.sql`.

### D-56 Poke

- **Decision.** A member can poke a friend who has not checked in today (IST), once per pair per IST day.
  `poke(target)` refuses the Ghost, yourself, a non-member, someone who has already checked in and a
  second poke. It writes a `poke` notification that names the poker, under the Nudges switch. The button
  is in the circle sheet next to each such member; `poke_targets()` tells the app who can be poked without
  any date arithmetic in the browser.
- **Judgement calls.** A poke to someone with Nudges off is accepted and quietly writes nothing, which uses
  up that day's poke. The reply does not say whether the person will see it.
- **Reference.** `supabase/migrations/20261226113000_nudges_and_pokes.sql`.

### D-57 Post text can be edited for 10 minutes (reverses D-34 for posts only)

- **Context.** [D-34](#d-34-database-foundation-single-group-row-level-security-no-edit-check-ins) made
  every post uneditable. Typos in a post that is already on four phones were the one thing people could
  not fix, short of deleting and posting again (and losing the reactions).
- **Decision.** The author of an Update, Showing Off or poll post can change its **text** for 10 minutes
  after posting (`supabase/migrations/20261226122000_post_edit_window.sql`). Three layers, so the rule
  holds whoever calls: the column privilege (clients may update only `body`), the policy
  (`posts_update_own`: the author, a current member, those three kinds, under 10 minutes old) and a
  trigger (nothing but `body` may change, the window is checked again, and `edited_at` is set by the
  database). The post then shows "· edited". The Ghost cannot edit.
- **Unchanged.** Daily check-in posts, recaps, check-ins themselves, comments and reactions are still
  never edited. Appearance ratings and body metrics are not touched.
- **Judgement calls.** A photo cannot be swapped and the category cannot change, only the text. A post
  that must have text (an Update with no photo, a poll question) cannot be edited to empty; the app says
  so before asking, and the database refuses anyway. Edits do not notify anyone.
- **Reference.** [feed.md](features/feed.md#editing-your-own-post), [database.md](database.md#posts).

### D-58 Polls

- **Context.** A way to ask the circle a quick question ("morning or evening walk?") without a long
  comment thread.
- **Decision.** A new post kind, `poll` (`20261226120000_post_kinds.sql`, `20261226123000_polls.sql`).
  The question is the post's text (up to 200 characters); two to four options (up to 60 characters,
  no two the same ignoring case) live in `poll_options`; one vote per member per poll lives in
  `poll_votes` (primary key `(post_id, user_id)`), and a vote can be changed. Clients write neither
  table: `create_poll()` makes the post and its options together (so a poll never exists without
  options) and `vote_in_poll()` upserts the one vote. Both are `security definer`, check membership
  themselves, and are granted to `authenticated` only.
- **Votes show names**, in the post sheet. Members and the Ghost read them. The Ghost cannot vote.
- **Judgement calls.** Voting happens in the post sheet (the card says "Vote", or "See votes" once you
  have voted), not on the card, so a card stays one shape. No closing date, no deleting an option, and a
  poll's question can be edited in the 10-minute window like any text.
- **Reference.** [feed.md](features/feed.md#polls), [database.md](database.md#polls).

### D-59 The weekly recap card

- **Context.** The weekly report is a screen people have to open. A card in the feed, with a few awards,
  makes the week a thing the group talks about.
- **Decision.** When `publish_weekly_report()` stores a week, a trigger on `weekly_reports`
  (`20261226124000_weekly_recap.sql`) writes one post of kind `recap` with the week and its awards.
  `publish_weekly_report()` and its schedule are untouched.
  - **Not authored by a member.** `author_id` is empty (it is nullable now, for recaps only), so nobody
    is credited, and `notify_on_post()` writes nothing for it. The weekly-report notification already
    tells the group.
  - **Same tables as any post.** Members react and comment through `reactions` and `comments`. Only the
    Ghost can delete a recap. It links to the full report.
  - **Awards, from behaviour only** (never body metrics, never appearance ratings): Most consistent
    (most daily check-in days), Streak keeper (longest running streak, in weeks), Most-hyped post (most
    reactions from other people on one post made that week), Sleep champion (most nights of 7 hours or
    more) and the roast, Couch MVP (fewest days over 8k steps).
  - **Ties.** Everyone on the best value shares the award. An award is left out when its best value is
    below the minimum (1, or 2 weeks for the streak) or when the winners would be every member, so nobody
    stands out. Couch MVP is left out when everyone is level. A week where nothing stands out shows
    "Nobody stood out this week."
  - **Winners are stored by display name** as a snapshot, like the report.
- **Judgement calls.** The newest recap is shown at the top of the unfiltered feed for three days
  (`RECAP_PIN_MS`), then falls into its place by date. The pin is in the app, so no query changes.
  "See the week in full" is an in-page anchor to the leaderboard heading on Home
  (`#leaderboard-heading`), which the Home layout must keep. The award titles and one-liners are copy
  waiting for the owner's approval ([feed.md](features/feed.md#the-weekly-recap)).
- **Reference.** [weekly-report.md](features/weekly-report.md), [database.md](database.md#weekly-recap-posts).

### D-60 The feed reads one page in one request, pages by cursor, and can be filtered

- **Context.** A page used to be several round trips (posts, then reactions, comment counts and
  authors) paged by offset, so a post deleted or added while someone was scrolling skipped or repeated
  another.
- **Decision.**
  - **One request per page.** Posts with the author's display name, the reactions with the reactors'
    display names, `comments(count)` and the poll options with their votes, as PostgREST embedded
    resources. Row level security applies to each embedded table, so the page holds only what the reader
    could already read. Ratings are loaded when a Showing Off sheet is opened, not for the page.
  - **Paging by `(created_at, id)`**, "older than the last post seen", with `posts_feed_idx` on exactly
    that order (it replaces the single-column `posts_created_at_idx`). Two notification indexes were added
    in the same migration, for the unread count and for the actor (`20261226125000_feed_paging_and_indexes.sql`).
  - **Filters**: a category (an update category, a showing-off category, polls or check-ins), a
    member, a text search (server-side `ilike` on the post text, with `%`, `_` and `\` escaped), and
    **Personal bests** (the update category of that name, one tap). A filtered feed is never kept on the
    device and is dropped from memory after a short while.
  - **A post page**, `/post/:id`, reusing the post sheet. It uses the post from the feed's cache when
    there is one and reads it by id otherwise. A deleted post, or one the person cannot read, shows a
    calm "This post isn't here" page. Phone and bell notifications and "Waiting for your rating" rows link
    to it.
- **Judgement calls.** Search covers post text, not comments, names or poll options. Filters are not
  kept in the address. A person who is neither a member nor the Ghost is told only members can read posts, and a
  post they cannot read looks the same as one that is deleted: the page does not say whether a post exists.
- **Reference.** [feed.md](features/feed.md#what-it-reads-and-writes), [database.md](database.md#posts).

### D-61 Photo links and the first page are kept on the device

- **Context.** [D-40](#d-40-feed-speed-smaller-photos-reused-photo-links-a-cached-first-screen) reused
  photo links in memory, so every cold start signed and downloaded each photo again, and the persisted
  feed held every page that had been loaded.
- **Decision.**
  - **Signed links are kept in `localStorage`** with their expiry, one key, so an app opened again within
    the hour does not download its photos again. Links are still **one hour** (they are bearer links). A
    link in its last ten minutes is not reused, expired entries are dropped quietly when read or written,
    and the copy is removed on sign-out. Uploads now set a long `cacheControl`, since an object's path is
    never reused.
  - **A photo that fails** is signed again and retried on its own, once per post, without reading the
    feed again.
  - **Only the first page of the feed is persisted** (`PERSIST_BUSTER` is now `v2`). Reading more pages
    works as before, but does not grow the stored copy.
  - **After reactions, only those posts' reactions are read** again; after a comment, only that thread is
    read and the count goes up by one. The feed itself is not refetched.
- **Judgement calls.** The links are kept by user and path, so one person's never serve another. The
  stored copy is a convenience copy of private-bucket links, and it holds nothing that body metrics
  could appear in.
- **Reference.** `src/lib/signed-url-cache.ts`, `src/lib/query/persist.ts`,
  [architecture.md](architecture.md#the-query-cache-kept-on-the-device).

### D-62 Offline behaviour, undo, and quicker updates

- **Context.** On a phone, a tap that silently does nothing is worse than one that says why.
- **Decision.**
  - **Offline pauses writes that need the server**: reactions, comments, voting and the post button are
    disabled with a short line ("You're offline, so ... paused"). `useOnline()` (`src/lib/use-online.ts`)
    reads the browser's `online` and `offline` events.
  - **A reaction or vote that fails is undone**, with a short message, rather than left looking sent.
  - **Delete responds at once.** The post leaves the feed immediately with "Post deleted"; if the delete
    fails it comes back, with an error message.
  - **Updates are quicker to make.** The default category is "General update", and the five categories
    are one-tap chips instead of a dropdown. Under Workout: "Marks today's check-in as a workout day."
    Showing Off keeps its select.
- **Judgement calls.** `navigator.onLine` can say "online" on a bad connection, so a failed write is
  still handled by the undo path.
- **Reference.** [feed.md](features/feed.md#offline-and-failures).

### D-63 Comments: delete your own, grow with the text, mention a member

- **Decision.** A person can delete their own comment, after one confirm step; the Ghost can delete any
  (the policies already allowed it). The comment box grows with the text, up to a limit. Typing `@` opens
  a list of the other members' **display names**; picking one inserts `@Name` and adds that member's id
  to `mention_ids` on the comment. An id is only sent while its `@Name` is still in the text.
- **Dependency.** The `comments.mention_ids uuid[] not null default '{}'` column, and the notification
  it causes, belong to the Notifications work. This feature only adds the column to
  `database.types.ts` and sends it when it is not empty, so it works against a database without the
  column until someone mentions a member.
- **Judgement calls.** The list shows display names only, never emails, and never offers yourself. The
  Ghost cannot comment, so cannot mention.
- **Reference.** [feed.md](features/feed.md#comments-and-mentions).

### D-64 Check-ins close at 11:55 PM, the reminder moves to 11 PM and the report waits for them

- **Context.** The daily check-in could be saved until midnight, the reminder came at 10 PM, and the
  weekly report published at 11 PM on Sunday, so a Sunday check-in saved between 11 PM and midnight
  was missed by the report.
- **Decision** (owner, 25 Dec 2026).
  - **A day's check-in can be saved until 23:55 IST.** The database refuses a later save with a clear
    error (`MR001`, "today's check-in closed at 11:55 PM IST"). The app shows "Today's check-in closed
    at 11:55 PM" from 23:55 to midnight, with no form, and the card says "Due by 11:55 PM IST ·
    reminder at 11 PM".
  - **The reminder is at 11 PM IST** (`30 17 * * *`), and it is the only one.
  - **The Sunday report publishes at 23:55 IST** (`25 18 * * 0`), when check-ins close, so it holds
    every check-in of the week. `current_report_week()` is unchanged and still returns that Sunday's
    week at 23:55.
  - The `checkin_reminder` copy now says 11 PM (the owner approves each line).
- **Consequences.** The jobs are rescheduled by scheduling the same names again. The earlier
  decisions that say 10 PM or 11 PM (D-33, D-34 and the product notes) are superseded and marked.
  Existing database tests that insert today's check-in as an ordinary user fail if run between 23:55
  and midnight IST, because the test clock cannot be faked.
- **Judgement calls.** The owner role (used by tests and repairs) is exempt from the cut-off, so
  repairs are never blocked. The report refuses a week before 23:55 on its Sunday, in the function
  itself, for every caller.
- **Reference.** `supabase/migrations/20261226130000_checkin_cutoff.sql`,
  `20261226131000_report_and_reminder_times.sql`, `supabase/tests/home-checkins.test.mjs`,
  [features/checkins.md](features/checkins.md), [database.md](database.md#check-in-cut-off-2355-ist).

### D-65 A review before the check-in is saved

- **Context.** A saved check-in cannot be edited, and a typo (15 hours of sleep, 8500 in a field that
  takes thousands) was permanent or an unhelpful "must be from 0 to 100".
- **Decision.** The form ends with a read-back ("Sleep 7.5h · Worked out · Steps not logged (counts as
  a miss). Save for good?") with **Save** and **Back**. Sleep over 14 hours gets a gentle warning, and
  still saves. Steps of 1000 or more are read as a raw count and offered as thousands ("8500 → 8.5K?"),
  cut down so 7999 steps never reads as 8K. Saving is disabled while offline.
- **Judgement calls.** Raw counts from 1 to 999 stay an error, because "500" is not clearly either.
  A raw count is kept to two decimals in thousands, which the column (`numeric(5, 2)`) holds.
- **Reference.** `src/features/checkins/components/DailyCheckinForm.tsx`, `schemas.ts`, `src/lib/use-online.ts`.

### D-66 One shared clock for "today", and links that open the check-in and the report

- **Context.** Home worked out the IST day once per render, so an app left open overnight showed
  yesterday's card, and a form opened before midnight could save for the wrong day.
- **Decision.** `useIstToday()` and `useCheckinOpen()` share one timer that wakes at 23:55 and at
  midnight IST and whenever the app becomes visible again (a suspended phone app can miss a timer).
  The form works the day out again at the moment of saving. Notifications link to
  `/home?checkin=1` (opens the check-in when today's is not saved and the window is open) and
  `/home?report=1` (opens the weekly report); Home removes the parameter once it has looked at it, and
  does nothing harmful when the target is unavailable.
- **Reference.** `src/features/checkins/hooks/use-ist-today.ts`, `src/routes/home.tsx`.

### D-67 Each kind of data stays fresh for as long as it can be trusted

- **Context.** Every query was stale after 30 seconds and read again on every focus, so Home asked the
  server for lists that rarely change each time the app was opened.
- **Decision.** The weekly report stays fresh until the next one is due (the newest report's week plus
  13 days, 23:55 IST, with a two-minute grace), or for five minutes if a publish is late. Circle lists
  (waiting, proposals, members) and the pending ratings stay fresh for 5 minutes, the caller's own
  check-ins for 10. The feed, the unread count, the live standings and the Home counts keep the 30
  second default. A mutation invalidates what it changes whatever the time, and a workout post also
  refreshes this week's progress.
- **Judgement calls.** The report's freshness is worked out from the report itself, so a read made as
  it is being published (which returns the previous week) is read again within minutes.
- **Reference.** `src/lib/query/stale-times.ts`, `src/features/weekly-report/freshness.ts`,
  [architecture.md](architecture.md#query-conventions).

### D-68 Home reads who checked in, the week so far, and one count

- **Context.** Home showed only last week, and read the full waiting, proposal and rating lists to show
  three small numbers.
- **Decision.** Three functions, all for members and the Ghost only and all `security definer`:
  `checked_in_today()` (names and a yes or no, never a value), `weekly_live_standings()` (the report's
  own counting through `weekly_metrics_for`, sleep, workout and steps only, no body data) and
  `home_counts()` (waiting, open votes, posts to rate, unread, in one row). The leaderboard shows last
  week's published result and "This week so far" side by side. The full lists load only when a sheet
  opens.
- **Judgement calls.** The waiting count calls `waiting_accounts()`, so it follows whatever rule that
  function has. The pending-rating count is capped at 50. The bell's unread count still has its own
  query.
- **Reference.** `supabase/migrations/20261226132000_home_functions.sql`, `src/features/home/`.

### D-69 Home loads less before it can be seen

- **Decision.** The check-in form and the circle sheet are fetched when first opened. The weekly
  report's stored snapshot is checked by a small hand-written function instead of zod. The package is
  marked `"sideEffects": ["*.css"]`, so features reached only through a barrel file no longer pull
  unused code into Home. The sizes are in the pull request description.
- **Judgement calls.** The comment form in the feed still brings the form libraries into Home; making
  it lazy is the next saving and belongs to the feed.
- **Reference.** `package.json`, `src/features/checkins/components/CheckinCard.tsx`.

### D-70 Progress charts over a chosen range, and a lighter past-weeks read

- **Context.** The Progress screen drew one small chart per body measure with tabs, showed the daily
  habits only as this week's dots, and read up to 52 full weekly reports (every member's line) to
  keep the caller's own.
- **Decision.**
  - **A time range** (1M, 3M, 6M, 1Y, All; default 3M) drives every chart. It is remembered on the
    device per person and nothing is sent anywhere.
  - **Weight, waist and body fat are all visible**, each a line chart. A week with no entry is a
    dashed bridge and a hollow marker, never an invented value; the starting point is a ring. The
    latest value and its change are in neutral words (lower or higher, never better or worse). The
    tooltip works by keyboard as well as by pointer, and every chart has a hidden table.
  - **Daily habits** (sleep, steps, workouts) are drawn over the range with their targets. A day with
    nothing logged is a dashed empty outline, never a zero. Over 35 days the bars are Monday-week
    averages of the days that were logged, and the caption says so. A past-weeks strip shows three
    marks per published week and the streak.
  - **The charts are plain SVG in React** with no new dependency, in the existing tokens, and are
    loaded only where they are shown, so Home carries none of them.
  - **Past weeks** are read through `own_report_weeks`, which returns only the caller's line from each
    report, instead of downloading the reports. The every-day table is built only when opened.
- **Judgement calls** (the owner can reverse each one).
  - **Averaging long ranges by week** keeps a year readable. Averages use only the days that were logged.
  - **Charts are SVG by hand, not a library.** More code to own, but about 55 kB for the whole screen,
    and exact control of "not logged".
  - **The range is a device setting**, not stored in the database.
- **Reference.** [progress.md](features/progress.md); migration `20261226141000_progress_reads.sql`.

### D-71 The weigh-in opens as a sheet on Home and Progress, and skipping the baseline is remembered

- **Context.** "Add this week's values" took the person to another screen, and the baseline prompt came
  back before every weigh-in for someone who had chosen not to give a starting point.
- **Decision.**
  - **`WeighInDue` on Home** is a quiet line, shown only to a member whose week is still open, that opens
    the weigh-in sheet in place. It never shows a number.
  - **Progress opens the same sheet** from its buttons, and `/progress?weighin=1` opens it and then
    removes the parameter, so back and refresh do not reopen it.
  - **"Skip the starting point" is remembered per person on the device** and can be undone from the
    weekly form.
- **Judgement calls.** The reminder is a line, not a banner, so Home keeps its layout. The sheet code is
  fetched on the first press. Hiding the baseline prompt also remembers the skip, so one choice is not
  asked twice.
- **Reference.** [progress.md](features/progress.md#home-and-the-weigh-in-ux5).

### D-72 One personal goal per member

- **Context.** The app had targets but no goals of the member's own.
- **Decision.** Each member may set one goal: workout days, step days or sleep nights a week (1 to 7),
  or a target weight, with an end date up to a year ahead. Table `member_goals` with row level security.
  A habit goal is visible to the circle as a sentence with its end date; a weight goal is visible to its
  owner only, the Ghost included. Changing a goal starts it again from today. Progress is worked out in
  the app from the owner's own check-ins and shown on Progress and Profile. Saved with an update, then
  an insert, because an upsert would need the right to change `user_id`.
- **Judgement calls.**
  - **Habit goals are public to members, weight goals are private**, as the owner's privacy rule for
    body data requires.
  - **One goal at a time** keeps the screen calm; more can be added later without a change of shape.
  - **A changed goal restarts**, so a weekly count never includes weeks before the change.
- **Reference.** [progress.md](features/progress.md#goals-n8); migration `20261226140000_progress_goals.sql`.

### D-73 My ratings: a private chart of the scores you received

- **Context.** Members can rate each other's Showing off posts but could not see how their own were rated
  over time.
- **Decision.** `my_received_ratings()` (members only, `security definer`) returns the averages for the
  caller's own posts, with how many members rated each. Raters are never named. Progress shows one chart
  per category on a fixed 1 to 5 scale, with a line that says the scores are impressions, not measurements.
- **Judgement calls.** Averages by day (two posts on a day are joined, weighted by raters) so no one's score
  is counted twice. Only current members' ratings count, as everywhere else. The section is private.
- **Reference.** [progress.md](features/progress.md#my-ratings-n10); migration `20261226141000_progress_reads.sql`.

### D-74 Export my data

- **Context.** A member should be able to take their data with them.
- **Decision.** `export_my_data()` builds one JSON document from the caller's own rows. The app saves it as
  a file, and also a CSV of daily check-ins, from the browser. Other people appear only as the display name
  of someone who rated the caller's post, never by email, and nothing of anyone else's is read. Members only.
- **Judgement calls.** Photo files are not in the export (the weeks that have one are listed). A missing
  reading is an empty CSV cell, not a zero. The document is built in the database so the rule "own rows only"
  is enforced where the data is.
- **Reference.** [progress.md](features/progress.md#export-my-data-n11); migration `20261226143000_export_my_data.sql`.

### D-75 Private progress photos

- **Context.** A weekly photo is a useful record, but it is the most sensitive thing in the app.
- **Decision.** A private bucket `progress-photos` and a table `progress_photos`, owner only. There is no policy
  for other members and none for the Ghost. One photo per person per week. The photo is resized on the device
  with the composer's rules, then uploaded, then its row is saved; a refused row removes the file again. Links are
  signed for an hour per visit. Removing a photo queues the file for the daily cleanup (the queue now records its
  bucket) and the nightly retention purge removes photos older than a year. Photos are never in the feed, a report
  or a notification. A then-and-now view compares two of your own photos.
- **Judgement calls.**
  - **One a week**, not unlimited, keeps storage small and the habit light.
  - **Owner-only, even from the Ghost**, as the privacy rule says; if the Ghost ever needs to remove a photo, that
    is a database action by the owner.
  - **The owner must redeploy the `cleanup-photos` function** after applying the migration.
- **Reference.** [progress.md](features/progress.md#private-progress-photos-n13); migration `20261226142000_progress_photos.sql`.

### O-01 Supabase email delivery (SMTP)

The built-in sender delivers only to members of your Supabase organization and allows roughly two
emails per hour, so friends will not receive confirmation emails.

| Option                                   | Notes                                                                 |
| ---------------------------------------- | --------------------------------------------------------------------- |
| Built-in sender                          | Fine for you alone; unusable for friends.                             |
| Custom SMTP (Resend or Brevo free tiers) | A sending domain or verified sender needed; enough for a small group. |
| Confirmation off during development      | Quick iteration; the "check your email" copy becomes a small fib.     |

**Recommendation.** Confirmation off while it is only you, custom SMTP before the first invitation.

### O-02 One Supabase project or two

The free plan allows two active projects; free projects pause after about a week of inactivity.

| Option                        | Notes                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------- |
| One project                   | Uses one slot; experiments and migrations touch the real data.                         |
| Two (development, production) | Safer migrations and policy changes; two key sets and redirect lists; both slots used. |

**Pausing:** the mitigation for free-plan pausing is decided in [D-33](#d-33-product-decisions-recorded-15-dec-2026) (a daily keep-alive added with the first table); the one-or-two-projects question itself stays open.

**Recommendation.** Start with one while there is no real data, add a development project when the
first migrations land.

### O-03 Keep the roughly 120 MB Supabase CLI devDependency?

| Option                   | Notes                                                                                  |
| ------------------------ | -------------------------------------------------------------------------------------- |
| Keep as a devDependency  | Versioned with the lockfile; every `npm ci` (CI, Workers Builds) downloads the binary. |
| Run on demand with `npx` | Faster installs; the CLI version is no longer locked by the lockfile.                  |

**Recommendation.** Keep it until installs hurt or the first migration work is done; then reconsider.
The wrapper script works either way.

### O-04 Muted text colour fails WCAG AA for small text

`--muted-foreground` is `#777d89` (taken from the wireframe). Computed contrast: 4.13:1 on white
cards and 3.79:1 on the page background `#f4f5f7`, below the 4.5:1 AA threshold for small text.
`#656b77` gives 5.35:1 and 4.91:1. Only this pair was measured; other pairs have not been audited.

| Option              | Notes                                                                      |
| ------------------- | -------------------------------------------------------------------------- |
| Keep `#777d89`      | Matches the wireframe exactly; fails AA for small text.                    |
| Change to `#656b77` | Passes AA on all three light surfaces; slightly darker than the wireframe. |

**Recommendation.** Change it (one token in `src/styles/globals.css`, update the table in
[design.md](design.md)) and record the deliberate deviation from the wireframe.

### O-05 A tiny Worker for missing `/assets/*`, or accept the limitation

| Option                           | Notes                                                                                                                                                                                            |
| -------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Accept the limitation            | No code; rollback and revert edge case remains.                                                                                                                                                  |
| Shorter `max-age` on `/assets/*` | Cheap middle ground; the precache makes it nearly free for returning visitors.                                                                                                                   |
| Worker that runs only on misses  | No `run_worker_first`; returns `404` with `Cache-Control: no-store` for `/assets/*` and serves `index.html` through the assets binding otherwise. Adds server code to an assets-only deployment. |

**Recommendation.** Accept for now; revisit if stale-chunk errors appear, starting with the shorter
`max-age`.

### O-06 Profiles table as the source of truth for the display name

Today the display name lives in `user_metadata`, which the user can edit and which is display-only.

| Option                     | Notes                                                                                              |
| -------------------------- | -------------------------------------------------------------------------------------------------- |
| Keep `user_metadata`       | No schema needed; not queryable by other members, not trustworthy for display across users.        |
| `profiles` table under RLS | Other members can read names through policies; one place to edit; needs a trigger or sign-up step. |

**Recommendation.** Add a `profiles` table in the first schema migration and read names from it.

**Resolved (PR #11):** the `profiles` table exists in the core schema migration, created by a trigger on `auth.users` ([D-34](#d-34-database-foundation-single-group-row-level-security-no-edit-check-ins), [database.md](database.md#profiles-and-the-display-name)). The app still reads the name from `user_metadata` until a screen uses the table.

### O-07 First-deploy risks

- The **`workers.dev` account subdomain** becomes part of the permanent origin (PWA, sessions,
  Supabase redirect URLs). Choose it deliberately; a custom domain avoids it.
- The **Worker name must equal `the-mirror`** (`name` in `wrangler.jsonc`) or Workers Builds fails.
- **Workers Builds uses npm 10.9.2** unless `packageManager` is set, while the lockfile is written by
  a newer npm; if `npm ci` rejects it, add `packageManager` (see
  [deployment.md](deployment.md#12-troubleshooting)).
- Build variables must be set for both production and preview builds.

**Recommendation.** Work through [deployment.md](deployment.md) once with a throwaway branch before
inviting anyone, and record the real dashboard labels there.

### O-08 Personal account details in `docs/deployment.md`

**Applied.** The personal email address that used to be in `docs/deployment.md` (the Cloudflare login
row and sign-up step) was replaced with the placeholder `you@example.com`. The GitHub account handle
remains by choice: it is the public repository owner and is part of the repository URL anyway.
Git history cannot be changed from here, so earlier commits may still contain the address; scrubbing
it from history would mean rewriting the repository history, which is the owner's call and is not
planned. Identity and privacy rules are enforced by review, not by `docs:check` (D-32).

### O-09 A stray `~/.supabase/cli-latest` file

An early run of the Supabase CLI outside the wrapper may have left a small `~/.supabase/cli-latest`
file in a developer's home folder. It is harmless (a cached version string) and is not touched by the
project. **Recommendation.** Delete it (and the folder if empty); always use `npm run supabase`.

### O-10 A wider accessibility audit

No other accessibility audit has been done (keyboard order, contrast of the status colours, screen
reader pass). **Recommendation.** Schedule one before real members join.

### O-11 What the next development phase could be (suggestion only)

A natural order, none of it designed yet: first the **database schema and RLS** for groups and
membership (including how the proposal-and-vote flow is enforced and how a non-member is kept
out), then a **profiles** table (O-06), then the **composer**. The wireframe and
[product-notes.md](product-notes.md) describe intent, but entities, columns and policies are for the
owner to specify; this repository deliberately contains none. Product decisions recorded since are in [D-33](#d-33-product-decisions-recorded-15-dec-2026).

**Updated (PR #11):** the database foundation (step 1 of that build order: tables for one group, memberships, posts, check-ins, reactions and comments, the profiles table, RLS and the photo bucket) is done, see [D-34](#d-34-database-foundation-single-group-row-level-security-no-edit-check-ins). The build order proposed by the agent and agreed to by the owner (not an owner decision) for the rest: navigation, onboarding and the waiting-for-approval screen; composer and feed (with reactions, comments, photos); daily and weekly check-ins and Progress; the weekly report, score, streak and leaderboard (SQL and `pg_cron`); membership proposals and votes; peer ratings; in-app notifications and web push; the Ghost admin UI.

### O-12 Tailwind scans every non-ignored file (found during the from-scratch check)

Tailwind 4 detects class names automatically in the project folder and relies on `.gitignore` to skip
`node_modules`, `dist` and similar. In a folder that is **not a git checkout** it does not do that: the
same source copied into a plain directory produced a 150 kB stylesheet (the real tree gives 27 kB)
because it scanned `node_modules`, and a 976.78 KiB precache instead of 960.16 KiB even after excluding
`node_modules`. Git checkouts (a clone, CI, Workers Builds) are not affected, so nothing is broken
today. The same auto-detection also reads tracked files that are not source, such as `docs/` and the
wireframe HTML; the effect on the current stylesheet was not measured.

| Option                                                                                             | Notes                                                                                                                                                              |
| -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Leave it                                                                                           | Works in every git checkout; a build from a tarball or a copied folder is bloated.                                                                                 |
| Declare the sources explicitly (`source(none)` or `source('../')` plus `@source` for `index.html`) | Builds no longer depend on `.gitignore`; classes used only in docs stop generating CSS. One line to change in `src/styles/globals.css`, then re-check the visuals. |

**Recommendation.** This is not a CI or Workers Builds risk, because both build from git checkouts. A
one-line `@source` fix in `src/styles/globals.css` is a worthwhile small follow-up, rather than part of
this documentation PR (PR #9 was documentation and verification only).

**Measured sizes.** The precache figures come from different runs: the canonical one is **960.16 KiB**
(27 entries), from a build in the working tree, which is a git checkout. In the plain copy, the
first build gave 1080.94 KiB (Tailwind scanned `node_modules`), and a second build with `node_modules`
excluded by hand gave 976.78 KiB (it still scanned the `dist/`, `.cache/` and `.wrangler/` folders
left in the copy).
