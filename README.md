# the-mirror

Private, invitation-only social accountability PWA for a group of friends

## Status

Foundation under construction, built PR-by-PR. The tooling baseline, design system, app shell (routing, sidebar, topbar, bottom nav) and placeholder pages exist; there is no real data yet. The Supabase foundation (validated environment, client, error and query conventions, empty `supabase/` folder) is in place; email and password authentication (sign up, sign in, sign out, route guards) is built, and the app is an installable PWA with an offline app shell (no offline data). The database schema comes next.

## Prerequisites

- Node.js ^22.22.2, ^24.15 or >=26 (`.nvmrc` pins 24 for CI parity)
- npm

## Scripts

| Script                        | Description                                                                                                   |
| ----------------------------- | ------------------------------------------------------------------------------------------------------------- |
| `npm run dev`                 | Start the Vite dev server                                                                                     |
| `npm run build`               | Type-check and build for production                                                                           |
| `npm run preview`             | Preview the production build locally                                                                          |
| `npm run preview:cf`          | Build, then serve `dist` with the local Cloudflare Workers emulator                                           |
| `npm run check:dist`          | Verify `dist` and `wrangler.jsonc` match the Workers setup, and `dist` holds no secret keys (run after build) |
| `npm run pwa:assets`          | Regenerate the PWA icon PNGs and `favicon.ico` from `public/pwa-icon.svg` (committed output)                  |
| `npm run supabase -- <args>`  | Run the project-local Supabase CLI (state kept in `.cache/`)                                                  |
| `npm run db:types`            | Regenerate `database.types.ts` from the hosted DB (needs env vars; see docs)                                  |
| `npm run lint`                | Lint with ESLint                                                                                              |
| `npm run format`              | Format all files with Prettier                                                                                |
| `npm run format:check`        | Check formatting without writing                                                                              |
| `npm run typecheck`           | Type-check all TypeScript projects                                                                            |
| `npm run test`                | Run the test suite once                                                                                       |
| `npm run test:watch`          | Run tests in watch mode                                                                                       |
| `npm run screenshots:install` | Download headless Chromium (~213 MB) into `node_modules` (one-time, local only)                               |
| `npm run screenshots`         | Capture wireframe/app screenshots into `.screenshots/` (local only)                                           |

## Environment

The app reads two public build-time variables, `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY`. Copy [`.env.example`](.env.example) to `.env.local` and fill them in; without them the app still runs and `/login` and `/register` explain what is missing. Never put a secret or `service_role` key in a `VITE_*` variable. Setup guide: [docs/environment-setup.md](docs/environment-setup.md).

## Design system

Tailwind v4 + shadcn/ui, styled after the wireframe. Tokens, components, breakpoints and voice: [docs/design.md](docs/design.md).

## Visual review

UI work is compared against an anonymized wireframe ([docs/wireframes/](docs/wireframes/)). Run `npm run screenshots:install` once, then `npm run screenshots` (start `npm run dev` first for the app). Screenshots are local-only and gitignored; see [docs/visual-review.md](docs/visual-review.md).

## Docs

- [docs/design.md](docs/design.md): design system, layout tokens, components
- [docs/product-notes.md](docs/product-notes.md): product behaviours implied by the wireframe (not implemented yet)
- [docs/visual-review.md](docs/visual-review.md): screenshot comparison against the wireframe
- [docs/auth.md](docs/auth.md): authentication flows, route guards, security notes, testing with a fake service
- [docs/environment-setup.md](docs/environment-setup.md): Supabase project, env variables, auth settings, `db:types`
- [docs/deployment.md](docs/deployment.md): Cloudflare Workers deployment
- [docs/pwa.md](docs/pwa.md): installable PWA, offline shell, update flow, what is never cached

## Deployment

Configured to deploy to Cloudflare Workers (static assets); see [docs/deployment.md](docs/deployment.md).

## Contributing / PR workflow

- Keep PRs small and logically scoped.
- Branch names follow `type/short-desc` (e.g. `chore/tooling`).
- Commit messages use Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`).
- PRs are squash merged, and CI must pass first.
- Every change is AI-built, then independently reviewed before the PR is opened, and is merged by a human.
