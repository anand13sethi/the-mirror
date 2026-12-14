# the-mirror

Private, invitation-only social accountability PWA for a group of friends

## Status

Foundation under construction. The project is scaffolded PR-by-PR; only the tooling baseline (React, Vite, TypeScript, ESLint, Prettier, Vitest, CI) exists so far.

## Prerequisites

- Node.js ^22.22.2, ^24.15 or >=26 (`.nvmrc` pins 24 for CI parity)
- npm

## Scripts

| Script                        | Description                                                                     |
| ----------------------------- | ------------------------------------------------------------------------------- |
| `npm run dev`                 | Start the Vite dev server                                                       |
| `npm run build`               | Type-check and build for production                                             |
| `npm run preview`             | Preview the production build locally                                            |
| `npm run preview:cf`          | Build, then serve `dist` with the local Cloudflare Workers emulator             |
| `npm run check:dist`          | Verify `dist` and `wrangler.jsonc` match the Workers setup (run after build)    |
| `npm run lint`                | Lint with ESLint                                                                |
| `npm run format`              | Format all files with Prettier                                                  |
| `npm run format:check`        | Check formatting without writing                                                |
| `npm run typecheck`           | Type-check all TypeScript projects                                              |
| `npm run test`                | Run the test suite once                                                         |
| `npm run test:watch`          | Run tests in watch mode                                                         |
| `npm run screenshots:install` | Download headless Chromium (~213 MB) into `node_modules` (one-time, local only) |
| `npm run screenshots`         | Capture wireframe/app screenshots into `.screenshots/` (local only)             |

## Design system

Tailwind v4 + shadcn/ui, styled after the wireframe. Tokens, components, breakpoints and voice: [docs/design.md](docs/design.md).

## Visual review

UI work is compared against an anonymized wireframe ([docs/wireframes/](docs/wireframes/)). Run `npm run screenshots:install` once, then `npm run screenshots` (start `npm run dev` first for the app). Screenshots are local-only and gitignored; see [docs/visual-review.md](docs/visual-review.md).

## Deployment

Configured to deploy to Cloudflare Workers (static assets); see [docs/deployment.md](docs/deployment.md).

## Contributing / PR workflow

- Keep PRs small and logically scoped.
- Branch names follow `type/short-desc` (e.g. `chore/tooling`).
- Commit messages use Conventional Commits (`feat:`, `fix:`, `chore:`, `docs:`).
- PRs are squash merged, and CI must pass first.
- Every change is AI-built, then independently reviewed before the PR is opened, and is merged by a human.
