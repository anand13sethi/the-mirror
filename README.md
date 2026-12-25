# The Mirror

Private, invitation-only social accountability PWA for a small group of friends.

## 1. What the project is

The Mirror is a single-page web app where a closed group of friends will keep each other honest
about fitness and self-improvement: updates, metrics, peer feedback and a little friendly roasting.
It is an installable PWA (it works as an app on a phone's home screen, and the app shell opens
offline). The look and the behaviour come from an anonymized wireframe in
[docs/wireframes/](docs/wireframes/); [docs/product-notes.md](docs/product-notes.md) records the
product decisions and the behaviours the wireframe implies.

There is no server of our own. The browser talks to a hosted [Supabase](https://supabase.com)
project (Postgres, Auth, row level security), and the built site is static files served by
Cloudflare.

### Status: what exists and what does not

| Exists                                                                                                                                                                                                                                                                                    | Does not exist yet                                                                                                    |
| ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| App shell: routing, sidebar, compact header, the floating pill navigation on phones and tablets (Home, Progress, Update, Profile, all equal), the access gate (a signed-in non-member sees "Waiting for approval") and the Ghost console at `/ghost` (admins only, not in the navigation) | Phone push proven on a real device (built; the owner's setup steps are in docs/database.md)                           |
| Design system (paper and ink, serif and sans): tokens, UI components, `/design` preview and the `/preview.html` screen harness (dev only), light theme only                                                                                                                               | Email notifications (never)                                                                                           |
| Sign up, sign in, sign out, password reset by email, route guards                                                                                                                                                                                                                         | Deleting the photos of expired history from storage (see [Retention](docs/database.md#retention-one-year-of-history)) |
| Home: today's check-in card, who has checked in, last week's standings and this week so far, week summary, membership card (propose, vote, the Ghost admits and removes), the feed with a pill to Update                                                                                  | Batched peer-rating reads (one read per Showing Off post on the page)                                                 |
| Update composer: updates with a category, Showing Off posts with a category and a photo                                                                                                                                                                                                   | Editing a saved check-in (by design: each check-in is saved once for the day)                                         |
| Progress: daily check-in (open until 11:55 PM IST, 11 PM IST reminder, a review before it is saved), weekly body check-in (Monday 8 AM IST reminder), the join baseline (skippable), this week's targets, your check-in history (last year), past weeks                                   |                                                                                                                       |
| Weekly report: published Sunday 11:55 PM IST, score, streak, leaderboard; a notification to every member                                                                                                                                                                                  |                                                                                                                       |
| Peer ratings on Showing Off posts (face and skin, hair and presentation, 1 to 5), a waiting list that links to the post, a notification to the author                                                                                                                                     |                                                                                                                       |
| Notifications: the bell, reactions, comments, proposals, decisions, ratings, the weekly report, reminders, two switches (activity and nudges), roast copy (eleven lines per kind)                                                                                                         |                                                                                                                       |
| Retention: history older than one year is deleted every night (`purge_expired_history`)                                                                                                                                                                                                   |                                                                                                                       |
| Data layer, env validation, build-time secret guard, PWA (manifest, icons, offline shell, update prompt, offline banner), Cloudflare Workers config and CI                                                                                                                                |                                                                                                                       |
| Database: six migrations with RLS, PGlite tests for each, hand-written types, keep-alive workflow                                                                                                                                                                                         |                                                                                                                       |

The owner applies migrations to the hosted Supabase project. The core schema, membership votes, weekly report, notifications and peer ratings are applied. The history and alerts migration (`20261216100000_history_and_alerts.sql`) is not applied yet. Apart from that, nothing has been exercised against a real Supabase project beyond the checks in [docs/database.md](docs/database.md), and nothing against a real Cloudflare deployment yet; see [docs/verification.md](docs/verification.md) for what was verified and what was not.

## 2. Technology stack

Major versions are the ones pinned in [package.json](package.json) (every dependency is pinned to an
exact version).

| Area            | Choice                                                                                                                    |
| --------------- | ------------------------------------------------------------------------------------------------------------------------- |
| Language, build | TypeScript 6, Vite 8, React 19                                                                                            |
| Routing         | React Router 8 in data mode (`createBrowserRouter`, lazy route modules, layout routes)                                    |
| Server state    | TanStack Query 5                                                                                                          |
| Backend         | `@supabase/supabase-js` 2 (Auth, Postgres, RLS); Supabase CLI 3 as an optional dev tool                                   |
| Styling, UI     | Tailwind CSS 4, shadcn-style components on `radix-ui` 1 (hand-written), `lucide-react` 1, `sonner` 2, Inter variable font |
| Forms           | react-hook-form 7, zod 4, `@hookform/resolvers` 7 (loaded only on the sign-in pages)                                      |
| PWA             | `vite-plugin-pwa` 2 (Workbox 7, `generateSW`), `@vite-pwa/assets-generator` 2                                             |
| Tests           | Vitest 5, Testing Library (React 16), jsdom 31                                                                            |
| Quality         | ESLint 10 + typescript-eslint 8, Prettier 3                                                                               |
| Hosting         | Cloudflare Workers static assets, Wrangler 4                                                                              |
| Screenshots     | Playwright 1.66 (local visual review only, not in CI)                                                                     |

## 3. Prerequisites

- **Node.js** `^22.22.2 || ^24.15.0 || >=26.0.0` (the `engines` field in `package.json`, enforced by
  `engine-strict` in `.npmrc`, so `npm` refuses to install on other versions). `.nvmrc` pins `24`,
  which is what CI and Cloudflare Workers Builds use.
- **npm** (it ships with Node). No other package manager is used.
- A Supabase project is **not** required to run the app (see section 7). A Cloudflare account is not
  required either: deployment is optional and the local emulator needs no login.

## 4. Local setup

```sh
git clone <repository-url> the-mirror
cd the-mirror
nvm use            # optional: picks the Node version from .nvmrc
npm ci             # install exactly what package-lock.json says
npm run dev        # http://localhost:5173
```

That is enough to see the app. To connect it to Supabase, add your own values first (section 6).

## 5. Installation commands

| Command                       | When to use it                                                                                                   |
| ----------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `npm ci`                      | First install and CI. Installs exactly the lockfile; fails if it disagrees with `package.json`.                  |
| `npm install <pkg>`           | Adding a dependency. `.npmrc` has `save-exact`, so the version is pinned without a `^`. Commit the lockfile too. |
| `npm run screenshots:install` | Optional. Downloads the headless Chromium shell (about 213 MiB) into `node_modules` for `npm run screenshots`.   |

Everything installs into the project folder: there are no global tools, and no step needs `sudo`.
Note that `npm ci` also downloads the Supabase CLI binary (about 120 MB on macOS arm64, about 145 MB on Linux x64, which is what CI and Workers Builds download) because
the CLI is a dev dependency; see [docs/decisions.md](docs/decisions.md) for that trade-off.

## 6. Environment configuration

The app reads two **public** build-time variables:

| Variable                           | Value                                                                                                          |
| ---------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`                | Your project URL, `https://<project-ref>.supabase.co`                                                          |
| `VITE_SUPABASE_PUBLISHABLE_KEY`    | Your publishable key, starts with `sb_publishable_`                                                            |
| `VITE_VAPID_PUBLIC_KEY` (optional) | The public VAPID key for phone notifications; see [database.md](docs/database.md#web-push-phone-notifications) |

```sh
cp .env.example .env.local   # then fill in your own values and restart `npm run dev`
```

- `.env.example` is committed with **empty** values on purpose: copying it unchanged leaves the app
  in its "Supabase isn't configured" state instead of looking configured with fake values.
  `.env.local` (and every `.env*` file except the example) is git-ignored.
- Vite inlines every `VITE_*` value into the JavaScript bundle at build time, so anyone who opens the
  site can read them. Only the publishable key belongs here. The legacy `anon` key is not accepted.
- **Secret-key guard.** `npm run dev`, `npm run build` and the tests fail if any `VITE_*` value is an
  `sb_secret_` key or a JWT with role `service_role` (`vite.config.ts` calls
  `src/config/env-validation.ts`). `npm run check:dist` scans the built `dist/` as a second line of
  defence. Neither prints the value.
- Values are baked in at build time: change them, then restart the dev server or rebuild.

Full walkthrough: [docs/environment-setup.md](docs/environment-setup.md).

## 7. Running the application

```sh
npm run dev
```

Open <http://localhost:5173>.

- **Without Supabase configured** (no `.env.local`): `/` redirects to `/home`, which needs a
  signed-in user, so every page redirects to `/login`. `/login` and `/register` show a
  "Supabase isn't configured" card that names the missing variables. Nobody can sign in, but the
  shell, design system and `/design` still work.
- **With Supabase configured**: `/login` and `/register` show the real forms. After signing in you
  land on `/home` (or the page you were trying to reach).
- **`/design`** is a development-only component preview. It is registered only when
  `import.meta.env.DEV` is true, so production builds answer it with the 404 page.
- **`npm run preview`** serves the production build with Vite at <http://localhost:4173>.
- **`npm run preview:cf`** builds, then serves `dist/` with the local Cloudflare Workers emulator
  (`wrangler dev`) at <http://127.0.0.1:8787>, with the same SPA fallback and `_headers` rules as
  production. It needs no account or login.

The service worker is registered only in production builds, so use one of the preview commands to
test PWA behaviour ([docs/pwa.md](docs/pwa.md)).

## 8. Building the application

```sh
npm run build        # tsc -b && vite build  ->  dist/
npm run check:dist   # post-build guard: SPA config, PWA files, no secrets in dist/
npm run preview      # or: npm run preview:cf
```

`dist/` holds the static site plus `sw.js`, `manifest.webmanifest`, `_headers` and `robots.txt`.
`check:dist` fails if the Workers SPA setting drifted, a catch-all `_redirects` file appeared, the
manifest or service worker is wrong (for example runtime caching or a Supabase URL in `sw.js`), or
a secret-shaped value is in the output.

## 9. Supabase setup

A hosted Supabase project (Free plan) is the backend; there is no local Supabase stack and no Docker.
Short version:

1. Create a project in the Supabase dashboard.
2. Copy the Project URL and the **publishable** key into `.env.local` (section 6) and, for deployed
   builds, into the Cloudflare build variables.
3. Under Authentication, set the Site URL and the redirect allow-list, and decide how email is sent
   (the built-in sender only reaches members of your Supabase organization).
4. Apply the schema in `supabase/migrations/` (the owner does this, with `npm run supabase -- db push --remote` or the SQL editor), make
   one account the Ghost, add the keep-alive secrets and admit the first members:
   [docs/database.md](docs/database.md).

The schema, who can read and write what, and how it is tested: [docs/database.md](docs/database.md).
Free-tier behaviour and type generation: [docs/environment-setup.md](docs/environment-setup.md). How
sign-in works: [docs/auth.md](docs/auth.md).

## 10. Cloudflare deployment

The site is deployed as an **assets-only Cloudflare Worker** (Workers static assets), built from
GitHub by Workers Builds. It is **Workers, not Pages**, because a Pages site lives on `pages.dev`
and a Worker on `workers.dev`, so moving later would change the origin and break installed PWAs,
stored sessions and Supabase redirect URLs. Configuration is in `wrangler.jsonc` (SPA fallback via
`not_found_handling`), `public/_headers` and `public/robots.txt`. Account setup, build settings,
preview URLs and troubleshooting: [docs/deployment.md](docs/deployment.md).

## 11. Folder structure and architectural conventions

```text
src/
  app/          app composition: App, route tree, error pages, PWA registration
  routes/       one lazy module per page (login, home, progress, ...)
  features/     vertical slices (today: auth); services/ is the only place that touches Supabase
  components/   ui/ (primitives), common/ (states, forms), layout/, navigation/
  hooks/        app-wide hooks     config/  env validation     lib/  errors, query client, supabase client
  styles/       Tailwind tokens    test/    test helpers
public/  scripts/  supabase/  docs/  .github/
```

The layering rule, enforced by ESLint:

```text
routes / components / app  ->  features (public entry only)  ->  features/<name>/services  ->  lib/supabase
```

Only feature services (and `src/lib`) may import Supabase, and other code uses a feature only
through its public entry (`@/features/<name>`, plus the optional `@/features/<name>/forms`).
Row level security in the database is the only real access boundary; guards in the UI are a
convenience. More: [docs/folder-structure.md](docs/folder-structure.md) (the real tree and how to
add a feature) and [docs/architecture.md](docs/architecture.md) (data flow, auth flow, routes,
errors, security model).

## npm scripts

| Script                        | What it does                                                                                           |
| ----------------------------- | ------------------------------------------------------------------------------------------------------ |
| `npm run dev`                 | Vite dev server on port 5173 (service worker off)                                                      |
| `npm run build`               | `tsc -b`, then `vite build` into `dist/`                                                               |
| `npm run preview`             | Serve `dist/` with Vite (port 4173)                                                                    |
| `npm run preview:cf`          | Build, then serve `dist/` with the local Workers emulator (port 8787)                                  |
| `npm run check:dist`          | Verify `dist/`: SPA setting, PWA files, no runtime caching, no secrets (run after build)               |
| `npm run docs:check`          | Verify relative links in README and docs, README scripts table vs `package.json`, home-directory paths |
| `npm run lint`                | ESLint with `--max-warnings 0`                                                                         |
| `npm run typecheck`           | `tsc -b` over the app and the Node config projects                                                     |
| `npm run format`              | Prettier, write                                                                                        |
| `npm run format:check`        | Prettier, check only                                                                                   |
| `npm run test`                | Vitest, run once                                                                                       |
| `npm run test:watch`          | Vitest in watch mode                                                                                   |
| `npm run supabase -- <args>`  | Run the project-local Supabase CLI with its state kept in `.cache/` (never run a bare `supabase`)      |
| `npm run db:types`            | Regenerate `database.types.ts` from the hosted database (needs `SUPABASE_PROJECT_ID` and a token)      |
| `npm run pwa:assets`          | Regenerate the PWA icon PNGs and `favicon.ico` from `public/pwa-icon.svg` (output is committed)        |
| `npm run screenshots:install` | Download headless Chromium into `node_modules` (about 213 MiB, one time)                               |
| `npm run screenshots`         | Capture wireframe and app screenshots into `.screenshots/` (local only)                                |

## Contributing

- Branch names are `type/short-desc` (for example `feat/pwa`, `docs/foundation`).
- Commit messages use [Conventional Commits](https://www.conventionalcommits.org/) (`feat:`, `fix:`,
  `chore:`, `docs:`).
- Keep pull requests small and scoped to one concern. They are **squash merged** and CI should pass
  first (by convention; whether the ruleset enforces the check is not verified).
- Fill in the [pull request template](.github/pull_request_template.md): summary, how to test,
  screenshots for UI changes, the independent review verdict, and the checklist.
- CI ([`.github/workflows/ci.yml`](.github/workflows/ci.yml)) runs `npm ci`, `lint`, `typecheck`,
  `format:check`, `test`, `build`, `check:dist` and `docs:check`. Run the same commands locally
  before pushing. Changing documentation? `npm run docs:check` catches broken links and a drifting
  scripts table.
- Every change is AI-built, then independently reviewed before the pull request is opened, and is
  merged by a human.
- The repository is **public**: never commit secrets, real names, personal email addresses or
  screenshots with personal data.

## Docs index

| Document                                               | What it covers                                                                        |
| ------------------------------------------------------ | ------------------------------------------------------------------------------------- |
| [docs/architecture.md](docs/architecture.md)           | Layers, provider tree, data and auth flow, route tree, errors, security, PWA summary  |
| [docs/folder-structure.md](docs/folder-structure.md)   | The real tree, what each folder is for, how to add a feature, planned feature folders |
| [docs/decisions.md](docs/decisions.md)                 | Decision log (ADR style), known limitations, open decisions for the owner             |
| [docs/verification.md](docs/verification.md)           | Definition of Done checklist with evidence, bundle sizes, what is not verified        |
| [docs/auth.md](docs/auth.md)                           | Authentication flows, route guards, `next` sanitiser, security notes, testing         |
| [docs/database.md](docs/database.md)                   | Tables, who can read and write what, applying migrations, the Ghost, RLS tests        |
| [docs/environment-setup.md](docs/environment-setup.md) | Supabase project, env variables, auth settings, SMTP, `db:types`                      |
| [docs/deployment.md](docs/deployment.md)               | Cloudflare Workers Builds, previews, headers, limits, troubleshooting                 |
| [docs/pwa.md](docs/pwa.md)                             | Manifest, service worker, caching rules, update flow, offline banner                  |
| [docs/design.md](docs/design.md)                       | Design tokens, components, breakpoints, z-index scale, adding shadcn components       |
| [docs/visual-review.md](docs/visual-review.md)         | Screenshot tooling to compare the app with the wireframe                              |
| [docs/product-notes.md](docs/product-notes.md)         | Product decisions (15 Dec 2026) and wireframe-derived behaviours (not implemented)    |
| [docs/features/progress.md](docs/features/progress.md) | Progress charts, the weigh-in, goals, private ratings, export and private photos      |
| [docs/wireframes/README.md](docs/wireframes/README.md) | The anonymized wireframe and the rules for it                                         |
| [supabase/README.md](supabase/README.md)               | The `supabase/` folder and the CLI wrapper                                            |

## Known limitations

Known limitations (for example how missing assets behave under Workers SPA mode) and the decisions
that still need the owner's call are listed in [docs/decisions.md](docs/decisions.md).
