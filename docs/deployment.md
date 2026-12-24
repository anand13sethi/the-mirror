# Deployment (Cloudflare Workers static assets)

> Docs index: [README](../README.md#docs-index). Related: [architecture](architecture.md), [environment-setup](environment-setup.md), [decisions](decisions.md#d-06-cloudflare-workers-static-assets-not-pages).

The Mirror is a static single-page app. It is deployed as an assets-only Cloudflare Worker (no
server code) and built from GitHub by **Workers Builds**: every push to `main` deploys production,
and every push to another branch creates a Preview (with a URL posted on the pull request).

| Setting            | Value                                                      |
| ------------------ | ---------------------------------------------------------- |
| GitHub repository  | `anand13sethi/the-mirror`                                  |
| Cloudflare login   | `you@example.com` (personal, 2FA on)                       |
| Worker name        | `the-mirror` (must equal `name` in `wrangler.jsonc`)       |
| Production branch  | `main`                                                     |
| Build command      | `npm run build`                                            |
| Deploy command     | `npx wrangler deploy` (dashboard default)                  |
| Preview command    | `npx wrangler preview` (dashboard default for new Workers) |
| Root directory     | repository root (leave default)                            |
| Node.js            | from `.nvmrc` (24); no variable needed                     |
| Production address | `https://the-mirror.<account-subdomain>.workers.dev`       |
| Config in the repo | `wrangler.jsonc`, `public/_headers`, `public/robots.txt`   |

## Why Workers and not Pages

Cloudflare Pages is Cloudflare's legacy path: its docs now say new static sites and Git-connected
apps should start with Workers, and the dashboard hides Pages behind a small "legacy" link. No end
date for Pages was found in the docs reviewed, and it still works. The deciding factor is the
**address**: a Pages site lives on `*.pages.dev` and a Worker on `*.workers.dev`, so moving later
would change the app's origin. An origin change breaks installed PWAs, stored sessions and the
Supabase redirect URL allow-list. Choosing Workers now fixes the origin once.

Sources: [Pages overview](https://developers.cloudflare.com/pages/),
[Pages to Workers guide](https://developers.cloudflare.com/workers/static-assets/migration-guides/migrate-from-pages/).

## 1. Create the Cloudflare account

1. Sign up at <https://dash.cloudflare.com/sign-up> with `you@example.com`, then verify the
   email address (2FA can lock the account if the email is unverified).
2. Enable two-factor authentication. Open the profile menu (top right), choose **My Profile**, open
   the **Authentication** tab, find **Two-Factor Authentication**, select **Set up**, then add
   **Mobile App Authentication** (or a security key). Save the backup codes in a password manager.
   ([2FA docs](https://developers.cloudflare.com/fundamentals/user-profiles/2fa/))

No domain and no payment method are required to create a Worker on the free plan.

## 2. Choose the `workers.dev` account subdomain (do this first)

Every Worker is served at `https://<worker-name>.<account-subdomain>.workers.dev`, so the
subdomain is part of the app's permanent address, the PWA's origin and every Supabase redirect URL.
([workers.dev docs](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/))

- Set it before creating the Worker: in the dashboard open **Compute** > **Workers & Pages** and
  use **Change** next to **Your subdomain** (a Cloudflare dashboard prompt may ask for it the first
  time a Worker is created).
- Pick a short, neutral name that does not reveal a personal name or email address (for example
  something like `mirror-apps`; names are unique across Cloudflare, so the first choice may be
  taken). Do not reuse the email prefix.
- It is one subdomain per account, shared by all Workers on the account.
- It **can** be changed later, but the change applies to every Worker in the account, and reports
  from users of the dashboard say old URLs stop working immediately with no redirect. A change would
  therefore break the installed PWA origin and all Supabase redirect URLs. Treat it as permanent,
  or attach a custom domain (section 10) before real users install the app.

## 3. Create the Worker from GitHub (Workers Builds)

([Builds docs](https://developers.cloudflare.com/workers/ci-cd/builds/),
[GitHub integration](https://developers.cloudflare.com/workers/ci-cd/builds/git-integration/github-integration/))

1. In the dashboard open **Compute** > **Workers & Pages** and select **Create application**.
2. Choose **GitHub** (the button may be labeled "Import a repository" / "Continue with GitHub").
3. Sign in to GitHub as **`anand13sethi`** and authorize **Cloudflare Workers & Pages**. On the
   GitHub install screen choose **Only select repositories** and select **only `the-mirror`**, then
   install. Review the permission list GitHub shows before accepting.
   To change this later: <https://github.com/settings/installations> > **Cloudflare Workers and
   Pages** > **Configure** > **Repository access**.
4. Back in Cloudflare, select the `anand13sethi/the-mirror` repository and configure the project:

   | Field                 | Value                                                                 |
   | --------------------- | --------------------------------------------------------------------- |
   | Project / Worker name | `the-mirror` (must match `wrangler.jsonc`; the build fails otherwise) |
   | Production branch     | `main`                                                                |
   | Build command         | `npm run build`                                                       |
   | Deploy command        | `npx wrangler deploy`                                                 |
   | Root directory        | leave empty (repository root)                                         |
   | Build variables       | none for now (see section 5)                                          |

5. Select **Save and Deploy**. The first build installs dependencies, runs `npm run build`, then
   `npx wrangler deploy`, which uploads `dist/` as the Worker's static assets.
6. Open the URL shown after the build: `https://the-mirror.<account-subdomain>.workers.dev`.
7. Check **Settings** > **Build** > **Branch control**: **Enable Preview Builds** should be on
   (default for new Workers) and the Preview command should be `npx wrangler preview`.

Notes:

- Workers Builds runs the `wrangler` version pinned in `package.json` (Worker Previews need 4.135.0
  or newer; the repo pins 4.173.1). Bump it deliberately.
- Cloudflare creates a build API token automatically. Its permissions are broad: Account: Account
  Settings (read), Workers Scripts (edit), Workers KV Storage (edit), Workers R2 Storage (edit);
  Zone: Workers Routes (edit) on all zones; User: User Details (read), Memberships (read)
  ([API token docs](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/#api-token)).
  A narrower custom token can be selected under **Settings** > **Build** > **API token**.
- The Worker name, compatibility date, assets directory and SPA routing live in `wrangler.jsonc`
  (runtime configuration). The Git connection, commands and build variables live only in the
  dashboard.

## 4. Node.js version

The Workers Builds image preinstalls Node.js 22.23.4 and 24.22.1 (default 24.22.1) and reads
`.nvmrc` and `.node-version` files, or a `NODE_VERSION` build variable
([build image](https://developers.cloudflare.com/workers/ci-cd/builds/build-image/)). The repo's
`.nvmrc` (`24`) is enough, so no `NODE_VERSION` variable is set. If one is ever added, keep it in
sync with `.nvmrc` and `engines` in `package.json`.

The build image uses npm 10.9.2 unless `packageManager` is set in `package.json`. The lockfile is
written by a newer npm, so see Troubleshooting (section 12) if `npm ci` fails on the first build.

## 5. Environment variables

The app needs two public variables to talk to Supabase; where to find the values and how to
create a project is in [environment-setup.md](environment-setup.md). Without them the build still
succeeds and the app shows a "Supabase isn't configured" card on `/login` and `/register`.

On Workers Builds, `VITE_*` values are **build variables**: **Settings** > **Build** > **Build
variables and secrets**. They exist only in the build container, are inlined into the JavaScript
bundle by Vite, and are therefore public. Never put a secret or service-role key in a `VITE_*`
variable. `npm run build` fails, and so does `npm run dev`, if any `VITE_*` value looks like a
secret (an `sb_secret_` key or a `service_role` JWT), so a pasted secret stops the Workers Build
before anything is deployed. `npm run check:dist` is a second line of defence that scans `dist/`
(CI runs it; Workers Builds only runs `npm run build`). A changed value only takes effect after a new build (push a
commit or **Retry build**). Variables:

- `VITE_SUPABASE_URL`
- `VITE_SUPABASE_PUBLISHABLE_KEY`
- `VITE_VAPID_PUBLIC_KEY` (optional; the public VAPID key that turns on phone notifications)

Cloudflare's Builds API keeps production and preview build variables as separate sets
(`production_settings` and `previews_base_config`). Set the variables for both so preview builds
work. Runtime `vars` in `wrangler.jsonc` are not used: there is no Worker code to read them.

## 6. Preview URLs for pull requests

With **Enable Preview Builds** on, every push to a branch other than `main` runs the build command
and then `npx wrangler preview`, which creates or updates a **Preview** for that branch under the
same Worker. Pushes to the same branch update the same Preview URL; each deployment also gets an
immutable Deployment URL.
([Build branches](https://developers.cloudflare.com/workers/ci-cd/builds/build-branches/),
[Previews](https://developers.cloudflare.com/workers/previews/))

- **From the PR:** Cloudflare posts a comment with the build status and the Preview URL, and adds a
  check run (**Details** shows the build).
- **From the dashboard:** Worker > **Previews** section (Preview URLs) and **Deployments** > **View
  build history** (logs, retained 90 days).
- **URL shape on workers.dev:** `<preview-name>-the-mirror.<account-subdomain>.workers.dev`
  (latest) and `<deployment-id>-the-mirror.<account-subdomain>.workers.dev` (one exact
  deployment). The preview name defaults to the Git branch name. The exact format is shown in the
  PR comment.
- The `previews` block in `wrangler.jsonc` is required by `wrangler preview` and is empty because a
  static site needs no preview-specific variables or bindings.
- `workers.dev` Preview URLs carry `X-Robots-Tag: noindex` from Cloudflare, in addition to the
  headers in `public/_headers`.
- Previews do not use production settings. Build variables for previews are configured separately
  (section 5).
- Because `preview_urls` is `true`, each deployed production version also has its own public
  **Version URL**. All URLs (production, Previews and Version URLs) are public. They are kept out
  of search results only by the `X-Robots-Tag: noindex, nofollow` header in `public/_headers`
  (`robots.txt` deliberately allows crawling so that crawlers can read that header). The older
  `wrangler versions upload` flow is not used for branches and PRs; current Cloudflare docs
  recommend Previews.
- Limits: 100 Previews per Worker on the free plan (oldest is deleted automatically).

## 7. Keeping the site private

Preview and `workers.dev` URLs are public by default. The app is invitation-only at the
application layer and is not indexed (`X-Robots-Tag: noindex, nofollow` on every response, and
`robots.txt` allows crawling only so that crawlers can see that header). To also require sign-in
at the Cloudflare edge, use **Cloudflare Access**, which can protect a Worker's production
`workers.dev` URL, its Preview URLs, or both
([workers.dev docs](https://developers.cloudflare.com/workers/configuration/routing/workers-dev/),
[Previews access control](https://developers.cloudflare.com/workers/previews/)). The Zero Trust
Free plan is described as "best for teams under 50 users"
([plans](https://www.cloudflare.com/plans/zero-trust-services/)). Whether Access interacts well
with an installed PWA is not verified; test before relying on it for production.

To switch off the `workers.dev` production URL later (for example after adding a custom domain),
set `"workers_dev": false` in `wrangler.jsonc` and redeploy (disabling it only in the dashboard is
re-enabled by the next `wrangler deploy`). That does not disable Preview or Version URLs; control
those with `preview_urls`.

## 8. SPA routing, `_redirects` and `_headers`

**Routing.** `wrangler.jsonc` sets `assets.not_found_handling` to `"single-page-application"`: a
request that matches no file is answered with `/index.html` and status 200, so a refresh on
`/progress` or `/ghost` loads the app and React handles the route
([SPA docs](https://developers.cloudflare.com/workers/static-assets/routing/single-page-application/)).
There is therefore **no `_redirects` file**: a catch-all rule is unnecessary and could rewrite real
JS/CSS files. `npm run check:dist` fails if `dist/_redirects` has a catch-all, if the SPA setting
or `assets.directory` in `wrangler.jsonc` drift, or if `index.html`, `_headers` or `robots.txt` are
missing from `dist/`. Do not switch the mode to `"404-page"`.

**Headers.** `public/_headers` is copied into `dist/` and applied to static asset responses
([headers docs](https://developers.cloudflare.com/workers/static-assets/headers/)):

- Limits: 100 rules, 2,000 characters per line, one `*` splat per pattern, `! Header` detaches a
  header added by an earlier rule. Rules are matched on the request URL and all matching rules are
  applied; the same header from two rules is joined with a comma, which corrupts `Cache-Control`,
  so the rules in the file never overlap on it. (Local checks show a single `Cache-Control` value
  on every path tested.)
- `/*` adds `nosniff`, `Referrer-Policy`, `X-Frame-Options: DENY`, `Permissions-Policy`
  (`microphone=()`, `geolocation=()`; `camera` is deliberately omitted, the browser default is
  `self`, and the photo-capture work decides later) and `X-Robots-Tag: noindex, nofollow`.
- `/` is `no-cache` (the app shell). `/index.html` redirects (307) to `/`, so it needs no rule.
  Deep links served by the SPA fallback keep Cloudflare's default
  `public, max-age=0, must-revalidate`, which also revalidates on every load.
- `/assets/*` is `public, max-age=31536000, immutable` (Vite fingerprints these files).
- `/sw.js`, `/workbox-*.js` and `/manifest.webmanifest` are `no-cache` (the PWA files; see
  [pwa.md](pwa.md)). The unfingerprinted icons (`/pwa-*.png`, `/maskable-icon-*.png`,
  `/apple-touch-icon-*.png`, `/favicon.*`) are `public, max-age=86400`; none of those URLs match
  another rule that sets `Cache-Control`, so values are never joined.
- No default `Access-Control-Allow-Origin` is added by Workers static assets, so nothing needs to
  be detached.
- `/*` also sets a **Content-Security-Policy** (enforced, one line): `default-src 'self'`; scripts,
  the service worker, the manifest and fonts from this origin only; `connect-src` adds
  `https://*.supabase.co` and `wss://*.supabase.co`; `img-src` adds `blob:`, `data:` and
  `https://*.supabase.co` (signed Storage photos); `style-src` keeps `'unsafe-inline'` because Radix
  and Sonner set inline styles at runtime (scripts get no such allowance); `object-src 'none'`,
  `base-uri 'self'`, `form-action 'self'`, `frame-ancestors 'none'`. It was checked with
  `npm run preview:cf` and Playwright: `/login` loads, the service worker registers, the console is
  empty and no `securitypolicyviolation` fires; a request to another origin is blocked and one to a
  `*.supabase.co` host is not. Zod's `new Function` probe would be reported as a blocked eval, so
  `src/lib/zod-jitless.ts`, the first import of `src/main.tsx`, turns it off (`jitless`). If a custom Supabase domain is ever used, add it to
  `connect-src` and `img-src`. `npm run dev` and `npm run preview` do not serve `_headers`.
  The Supabase Auth redirect URL allow-list is configured in the Supabase dashboard, not in this
  repository ([environment-setup.md](environment-setup.md#5-auth-settings-to-configure)).

## 9. Verify a deep-link refresh

**Locally** (Workers emulator via `wrangler dev`; no account, no login, no telemetry; all state
stays in the gitignored `.wrangler/` folder):

```sh
npm run preview:cf                               # builds, then serves dist/ on http://127.0.0.1:8787
curl -i http://127.0.0.1:8787/progress           # 200, text/html, contains id="root"
curl -I http://127.0.0.1:8787/                   # Cache-Control: no-cache, X-Robots-Tag, ...
```

Open <http://127.0.0.1:8787/progress> in a browser and refresh: the app must load, not a 404. Stop
the emulator with `Ctrl+C`.

**Deployed:** open `https://the-mirror.<account-subdomain>.workers.dev/progress` and `/ghost`
directly in the address bar, refresh, and compare with
`curl -I https://the-mirror.<account-subdomain>.workers.dev/progress` (expect `HTTP/2 200`,
`content-type: text/html`, `x-robots-tag: noindex, nofollow`). Repeat on the PR's Preview URL
before merging.

## 10. Permanent origin, installed PWAs and custom domains

An origin is the scheme plus the full host. Installed PWAs, the service worker, local storage,
cookies/sessions and Supabase redirect URLs are all bound to it. Therefore:

- The production origin is `https://the-mirror.<account-subdomain>.workers.dev` until a custom
  domain is added. Add exactly that URL (and the Preview URL pattern, if previews need login) to
  the Supabase Auth redirect allow-list in the Supabase dashboard
  ([environment-setup.md](environment-setup.md#5-auth-settings-to-configure)).
- Renaming the Worker or changing the account subdomain changes the origin. Do not do either after
  users install the app.
- Cloudflare recommends running production Workers on a custom domain rather than `workers.dev`,
  which is treated as a free hobby site. A **custom domain** needs an active Cloudflare zone, meaning
  the domain's DNS must be on Cloudflare. Add it under Worker > **Settings** > **Domains & Routes** >
  **Add** > **Custom Domain**
  ([docs](https://developers.cloudflare.com/workers/configuration/routing/custom-domains/)).
  Adding a custom domain later creates a second origin; installed PWAs on `workers.dev` do not move
  to it. If a custom domain is planned at all, add it before sharing the app with friends.

## 11. Free-plan limits

| Limit                                       | Free plan                                    |
| ------------------------------------------- | -------------------------------------------- |
| Workers Builds: build minutes               | 3,000 per month                              |
| Workers Builds: concurrent builds / timeout | 1 / 20 minutes                               |
| Workers Builds: build variables             | 64, 5 KB each; build logs kept 90 days       |
| Static asset requests                       | free and unlimited                           |
| Worker script invocations                   | 100,000 per day (this project has no script) |
| Static asset files per version / file size  | 20,000 / 25 MiB                              |
| `_headers` rules / `_redirects` rules       | 100 / 2,000 static + 100 dynamic             |
| Workers per account / Previews per Worker   | 100 / 100                                    |
| Version retention                           | 30 days (100 newest and deployed kept)       |

Sources: [Workers Builds limits](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/),
[Workers limits](https://developers.cloudflare.com/workers/platform/limits/),
[static assets billing](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/).

## 12. Troubleshooting

- **Refresh on `/progress` returns 404 or a blank page:** check `wrangler.jsonc` (`assets.directory`
  is `./dist`, `not_found_handling` is `single-page-application`), that the build command is
  `npm run build`, and run `npm run build && npm run check:dist` locally.
- **Build fails: Worker name mismatch:** the dashboard Worker name and `name` in `wrangler.jsonc`
  must be identical (`the-mirror`).
- **First build fails: "You need to register a workers.dev subdomain...":** the account has no
  `workers.dev` subdomain yet, and Workers Builds is non-interactive so it cannot ask. Register or
  choose the subdomain first as described in section 2, then retry the build (**Retry build**).
- **Build fails: `npm ci` errors such as "package.json and package-lock.json are not in sync":**
  the Workers Builds image uses npm 10.9.2 by default, while the lockfile is written by a newer
  npm. Add `"packageManager": "npm@<the version used locally>"` to `package.json` (as Cloudflare's
  troubleshooting page suggests; it is not set today), commit, and retry the build.
- **Build fails: `engines` error:** the Node.js version must satisfy `engines` in `package.json`
  (section 4).
- **`VITE_*` change has no effect:** build variables apply at build time only; retry the build or
  push a commit. Production and preview variables are separate (section 5).
- **No Preview URL on the PR (comment shows "No Preview URL"):** a preview host must be enabled
  (`workers_dev` and `preview_urls` are `true` in `wrangler.jsonc`), the Preview command must be
  `npx wrangler preview`, and `wrangler` must be 4.135.0 or newer.
- **Cloudflare cannot see the repository:** adjust or reinstall the GitHub app (section 3, step 3)
  and make sure `the-mirror` is selected.
- **Stale chunk after a deploy ("Failed to fetch dynamically imported module", or JavaScript
  served as HTML):** see the known limitation below. A hard reload fixes it.

## Owner checklist: Supabase Auth settings for the hosted project

`supabase/config.jsonc` only configures the local stack. The hosted project is changed by hand in
the dashboard (**Authentication**), and the app's access rules assume these three:

1. **Confirm email: on** (**Sign In / Providers** > **Email**). The waiting list lists only accounts
   whose email is confirmed, so an address nobody owns can never be proposed or admitted
   ([auth.md](auth.md#the-waiting-list-needs-a-confirmed-email)).
2. **Minimum password length: 8** (**Sign In / Providers** > **Email**, or **Password security**).
   The forms already ask for 8; this makes the server agree.
3. **Secure password change: on** (**Sign In / Providers** > **Email**). Changing a password then
   needs a recent sign-in or a recovery link.

Optional, once all four friends have joined: turn **Allow new users to sign up** off
(**Sign In / Providers** > **User Signups**). Existing users still sign in; nobody else can register.
Turn it on again only to add someone.

Also check **URL Configuration**: the production origin and `<origin>/reset-password` are in the
redirect list. These settings are not verified from the repository; confirm them after saving by
registering a throwaway address and checking that it stays off the waiting list until confirmed.

## Known limitations

- **Missing assets return the app shell.** With SPA fallback, a request for a file that no longer
  exists (for example an old hashed chunk such as `/assets/old-abc123.js`) returns **200 with
  `text/html`** (the shell) and, because `/assets/*` matches, the `immutable` cache header. In the
  local emulator this happened for every request type, and a nested `assets/404.html` was ignored in
  this mode, so it cannot turn those responses into 404s. Real-edge behavior for non-navigation
  requests is documented only loosely.
- **Each deploy replaces the asset set.** A page opened before a deploy can request chunks that the
  new version no longer contains (Cloudflare's
  [version skew](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/)
  note). The app has a `vite:preloadError` handler (reload on a failed chunk import), and the PWA's
  service worker and update prompt keep an installed app on one version at a time; see
  [pwa.md](pwa.md#deployed-behaviour-missing-assets-and-stale-chunks), which also records how the
  missing-asset behaviour was checked and the consequence for rollbacks.
- The Supabase redirect URLs and Auth settings still have to be set in the Supabase dashboard (they
  are not part of the repository; see the owner checklist above).

## Not verified

Everything below needs a real Cloudflare account or edge and was not exercised; the docs were read
but the dashboard was not used:

- Exact dashboard labels and button names in sections 1 to 3 and 10 (Cloudflare changes them often;
  the legacy Pages flow is hidden, the Workers flow may differ slightly from the steps above).
- Whether the account subdomain is auto-assigned at account creation and whether the dashboard
  prompts for it on the first Worker (sources disagree); the effect of changing it (taken from
  third-party reports, not the official docs).
- The exact GitHub permissions listed on the consent screen, and the exact workers.dev Preview URL
  format (the docs page renders its placeholders ambiguously; the PR comment is authoritative).
- Whether Preview Builds are on by default for a brand-new Worker in the current dashboard (the docs
  say so; section 3, step 7 is the check).
- Header behavior, SPA fallback for non-navigation requests, and `Cache-Control` on the real edge
  (only the local `wrangler dev` emulator was exercised).
- Whether Zero Trust Free asks for a payment method, and Access with an installed PWA.
- The first Linux build on the Workers Builds image with npm 10.9.2 (whether `npm ci` accepts the
  lockfile written by the newer local npm).
- That the `workers.dev` subdomain error and the `packageManager` fix in Troubleshooting behave as
  described (taken from Cloudflare's docs and reports, not reproduced).
