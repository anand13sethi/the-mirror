# Verification report

> Docs index: [README](../README.md#docs-index). Related: [decisions](decisions.md), [architecture](architecture.md), [deployment](deployment.md).

Final check of the foundation (pull requests #1 to #9). Run on **2026-12-15**.

- Machine: macOS (Apple silicon), Node.js 26.13.1, npm 11.20.0. CI uses the Node version in `.nvmrc`
  (24); the engines range allows 22.22.2+, 24.15+ and 26+. Only Node 26 was run locally for this report.
- Method: tracked and new files were copied into a clean, git-ignored folder (`.cache/fresh-clone`,
  no `node_modules`, no `dist`, no `.env`), and everything below was run there from `npm ci`. The same
  quality commands were then run in the real working tree. The scratch folder was deleted
  afterwards.
- Everything was run **without** a real Supabase project and without a real Cloudflare deployment;
  see [Not verified](#not-verified).

## Result

All quality commands passed in the clean copy and in the working tree. The only code-facing
contradictions found were outdated wording in a few docs and one code comment (listed below); one
robustness finding (Tailwind source detection) is recorded as an open decision.

## Commands

| Command                              | Result                                                                                                                   |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------ |
| `npm ci` (engine-strict)             | 688 packages added in about 10 s, 0 vulnerabilities                                                                      |
| `npm run lint` (`--max-warnings 0`)  | passed                                                                                                                   |
| `npm run typecheck`                  | passed                                                                                                                   |
| `npm run format:check`               | passed                                                                                                                   |
| `npm test`                           | 31 test files, **424 tests** (421 in the original clean-copy run, before the docs-check tests were extended), all passed |
| `npm run build`                      | passed (type-check, then Vite build, then service worker generation)                                                     |
| `npm run check:dist`                 | `check:dist ok`                                                                                                          |
| `npm run docs:check`                 | passed (see the final run in the working tree below)                                                                     |
| `npm audit`                          | 0 vulnerabilities                                                                                                        |
| `npm run db:types` with no variables | prints which variables are missing, changes nothing, exits cleanly                                                       |
| `npm run supabase -- --version`      | `3.6.0`; state stays in `.cache/supabase-home`, nothing new appeared in the home folder                                  |
| `npm run screenshots:install`        | nothing to download (the project-local browser was already present)                                                      |

npm printed `install-scripts` notices after `npm ci` (esbuild, fsevents and workerd have install
scripts that are not covered by `allowScripts`); installs and builds worked. Left as is, with the
reasoning in [decisions.md](decisions.md#d-04-exact-dependency-pins).

## Runtime checks

Browser checks used Playwright with the project-local Chromium (`PLAYWRIGHT_BROWSERS_PATH=0`).

| Check                                                                                                                        | Result                                                                                                                                |
| ---------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run dev` with no environment variables: `/`                                                                             | redirects to `/login`, shows the "Supabase isn't configured" card                                                                     |
| same: `/register`, `/home`                                                                                                   | `/register` shows the same card; `/home` redirects to `/login`                                                                        |
| same: `/design`                                                                                                              | renders the design preview (development only)                                                                                         |
| same: unknown path                                                                                                           | renders "Nothing at this address" (the 404 page)                                                                                      |
| `npm run dev` with a fake URL and a fake `sb_publishable_` key: `/login`                                                     | real sign-in form (one email field, one password field)                                                                               |
| same: `/register`                                                                                                            | real register form; `/` and `/home` redirect to `/login`                                                                              |
| browser console and page errors during all of the above                                                                      | none                                                                                                                                  |
| `npm run preview:cf`: `/`, `/home`, `/progress`, `/ghost`, `/group`, `/profile`, `/login`, `/register`, an unknown deep path | all `200 text/html` (the app shell)                                                                                                   |
| `npm run preview:cf`: `/design` in a production build                                                                        | `200`, and the browser shows the 404 page (the route is development only)                                                             |
| `/sw.js` and `/manifest.webmanifest` headers                                                                                 | `200`, `no-cache`, `text/javascript` and `application/manifest+json`, plus the security headers and `x-robots-tag: noindex, nofollow` |
| `/robots.txt`                                                                                                                | `Allow: /`                                                                                                                            |
| `npm run preview` (port 4173)                                                                                                | `/login` answers `200`                                                                                                                |

The configured `/login` was captured at 390 px and 1280 px into the git-ignored `.screenshots/pr9/`
and looked correct: logo, title, tagline, one card with the two fields, the primary button and the
"Register" link, centered on the page background.

All servers were stopped afterwards; ports 4173, 5173 and 8787 were free and no project process was
left running.

## Definition of done

| Item                                                            | Status           | Evidence                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------------------------------------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Installs from scratch                                           | Done             | `npm ci` in the clean copy (688 packages, 0 vulnerabilities, engine-strict)                                                                                                                                                                                                                                                                                      |
| Dev server starts                                               | Done             | `npm run dev` ready in about 130 ms on port 5173; pages served                                                                                                                                                                                                                                                                                                   |
| App renders                                                     | Done             | Browser checks above; no console errors                                                                                                                                                                                                                                                                                                                          |
| Mobile navigation works                                         | Partly           | The bottom navigation, the sidebar and the shell are covered by `src/components/navigation/navigation.test.tsx` and `src/app/router.test.tsx` (jsdom). The signed-in shell can be seen in a real browser with a seeded fake session (as done in the PR #8 review) but not against a real Supabase session, and it was not re-opened in a browser for this report |
| All placeholder routes render                                   | Done             | `router.test.tsx` renders `/home`, `/progress`, `/group`, `/profile` and `/ghost` inside the shell, and the 404; the production server returns the shell for each path                                                                                                                                                                                           |
| Auth boilerplate wired to Supabase, handles missing credentials | Done (wiring)    | Unconfigured and configured states checked in a real browser; the service, provider, guards and forms are covered by tests against a fake service and a mocked Supabase auth client; intercepted-HTTP browser runs were done during the PR #7/#8 reviews and are not part of the repository. **No call to a real Supabase project** has been made                |
| PWA manifest and service worker configured                      | Done             | `dist/manifest.webmanifest` and `dist/sw.js` generated, 27 precache entries; `check:dist` guards the manifest, the precache scope and the absence of runtime caching; headers checked on the local Workers emulator                                                                                                                                              |
| Production build succeeds                                       | Done             | `npm run build`, `npm run check:dist`                                                                                                                                                                                                                                                                                                                            |
| Typecheck passes                                                | Done             | `npm run typecheck`                                                                                                                                                                                                                                                                                                                                              |
| Lint passes                                                     | Done             | `npm run lint` with zero warnings                                                                                                                                                                                                                                                                                                                                |
| Documentation complete                                          | Done             | README (11 sections, scripts table, docs index), `docs/` index, `npm run docs:check` (links, anchors, scripts table, forbidden strings)                                                                                                                                                                                                                          |
| No secrets committed                                            | Done             | `.env.example` has empty values; no `.env*` file is tracked; a scan of tracked files for key-shaped strings found only the obvious fakes in tests; the build fails on a `VITE_` secret and `check:dist` scans `dist/`                                                                                                                                            |
| No paid infrastructure                                          | Done (by design) | GitHub Actions on a public repository, Cloudflare Workers static assets and Supabase are all on free tiers as configured in the repository. Billing pages were not inspected                                                                                                                                                                                     |

## Bundle sizes

From `npm run build` in the working tree (sizes as Vite reports them, kilobytes of 1000 bytes):

| Output                                                          | Raw            | Gzip          |
| --------------------------------------------------------------- | -------------- | ------------- |
| Initial JavaScript, `index-*.js` (app, React, router, query)    | 448.41 kB      | 140.73 kB     |
| `vendor-supabase-*.js` (loaded on first visit, preloaded)       | 218.89 kB      | 56.75 kB      |
| `forms-*.js` (react-hook-form and zod; login and register only) | 128.65 kB      | 40.08 kB      |
| `index-*.css`                                                   | 27.08 kB       | 6.71 kB       |
| Each page chunk                                                 | 0.2 to 1.2 kB  | 0.2 to 0.7 kB |
| `sw.js`                                                         | 2.5 kB         | not measured  |
| **Precache** (27 entries)                                       | **960.16 KiB** |               |

The first view downloads the initial script, the Supabase vendor chunk and the stylesheet, about 204 kB
gzipped in total; the forms chunk is fetched only when the login or register page opens.

A build in the plain copy (not a git checkout) was larger: a 150 kB stylesheet and a 1080.94 KiB
precache on the first build, because Tailwind scanned folders that `.gitignore` normally hides. A
second build there, with `node_modules` excluded by hand, gave a 976.78 KiB precache (it still scanned
`dist/` and other leftovers). These are different runs of the same source in a non-checkout folder;
the canonical figure is the **960.16 KiB** from the working tree. The JavaScript chunks were
byte-identical in size. See [decisions.md](decisions.md#o-12-tailwind-scans-every-non-ignored-file-found-during-the-from-scratch-check).
The numbers in this table come from the working tree, which is a git checkout.

## Stale or wrong statements found and fixed

- `docs/auth.md`, `docs/deployment.md` and `docs/pwa.md` referred to "this PR", "a later PR" and a
  "Supabase PR" for work that is either done or not tied to a pull request; the wording now describes
  the state of the project instead.
- The comment in `src/components/layout/AuthLayout.tsx` described the old route wrapping; corrected to
  say `PublicOnly` wraps it in the route tree (comment only).
- The README scripts check initially matched unrelated `npm ci` and `npm install` rows; the check now
  reads only the "npm scripts" section.

## Not verified

These need something this verification did not have.

- **A real Supabase project.** No sign-up, sign-in, sign-out, session persistence or token refresh ran
  against a real backend; the email confirmation link, including the cross-device PKCE behaviour, was
  never exercised end to end. The Supabase redirect URL allow-list and password policy were not
  configured.
- **A real Cloudflare deployment.** No Workers Builds run, no preview URL, no real response headers,
  caching or compression at the edge, no `workers.dev` subdomain choice.
- **Cloudflare edge behaviour for missing `/assets/*`.** Only the local emulator was checked
  ([pwa.md](pwa.md#deployed-behaviour-missing-assets-and-stale-chunks)).
- **Installation on a real device.** The app was not installed to a home screen on iOS or Android, so
  the install prompt, icons, standalone display and the update toast on a real device are unchecked.
- **The offline experience in a real installed app.** Offline shell behaviour was tested earlier in a
  desktop Chromium against `vite preview`, not on a deployed origin.
- **Email delivery** (Supabase's built-in sender versus custom SMTP).
- **CI required-check enforcement.** The workflow runs, but whether the `main` ruleset marks the CI job
  as required lives in GitHub settings and was not inspected.
- **Other Node versions.** Only Node 26 was run locally; CI uses Node 24 from `.nvmrc`, and Node 22 was
  not tried.
- **Windows.** The scripts were written for macOS and Linux.
- **Accessibility audit.** Only one colour pair was measured (see
  [decisions.md](decisions.md#o-04-muted-text-colour-fails-wcag-aa-for-small-text)); no screen reader
  or keyboard audit was done.
