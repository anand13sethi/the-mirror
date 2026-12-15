# Environment setup (Supabase)

> Docs index: [README](../README.md#docs-index). Related: [architecture](architecture.md#environment-and-secret-safety), [auth](auth.md), [deployment](deployment.md).

The Mirror's backend is a hosted Supabase project (Postgres, Auth, row level security). There is no
local Supabase stack: we do not run Docker, and `supabase/` only holds the CLI config, the migrations
and their tests (the schema is described in [database.md](database.md)). Everything below uses the
hosted dashboard.

Dashboard menus move around occasionally. If a label here does not match, search the dashboard for
the setting name; the concepts are stable.

## 1. Create the project

1. Sign in at [supabase.com/dashboard](https://supabase.com/dashboard) with your personal account
   (create one if needed). Use a personal organization on the **Free** plan.
2. **New project**. Suggested name: `the-mirror`. Pick the region closest to the group.
3. Generate a database password and store it in your password manager. The app never uses it;
   keep it for emergencies only. It must never appear in this repo or in any `VITE_*` variable.
4. Wait for the project to finish provisioning.

## 2. Find the two values the app needs

| Variable                        | Where to find it                                                                                                                      |
| ------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| `VITE_SUPABASE_URL`             | **Project Settings** > **Data API** (Project URL), or the **Connect** dialog. Looks like `https://<ref>.supabase.co`.                 |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | **Project Settings** > **API Keys** > the **Publishable key**. Starts with `sb_publishable_`.                                         |
| `VITE_VAPID_PUBLIC_KEY`         | Optional. The **public** VAPID key for phone notifications, from `npx web-push generate-vapid-keys`. Leave empty to hide the feature. |

Copy the **publishable** key only. The same page also shows a **secret** key (`sb_secret_...`) and
a "legacy" tab with `anon` and `service_role` JWTs: ignore all of those.

### Why the publishable key, and why not the legacy anon key

- The publishable key is the current replacement for the legacy `anon` JWT. It is designed to sit
  in browser code. Supabase plans to retire the legacy `anon`/`service_role` keys (check the
  dashboard notice for the current timeline), so a new app should not start on them.
- The app accepts **only** `sb_publishable_...`. A legacy anon key is a JWT, and a `service_role`
  key is a JWT too: telling them apart means decoding the token. Accepting one format keeps the
  check and this documentation simple, and an old key pasted by mistake is reported as "invalid".
- **The build fails** if any `VITE_*` variable holds an `sb_secret_...` key or a JWT whose role is
  `service_role`. A small Vite plugin in `vite.config.ts` checks the merged `.env` files and
  process environment (which is where Cloudflare Workers Builds puts build variables), so it also
  stops `npm run dev` and `npm run build` on Cloudflare, before anything is built or deployed.
  The error names the variable and never prints the value. If a secret is ever detected, rotate
  it in the Supabase dashboard. As a second line of defence, `npm run check:dist` fails if a
  secret-shaped value ends up in `dist/`. The app itself also refuses to use such a value and
  shows the "secret key" card.

## 3. Local development

```sh
cp .env.example .env.local   # the values are empty; fill in your own
npm run dev
```

`.env.example` deliberately has empty values, so copying it unchanged leaves the app in the
"not configured" state instead of looking configured with fake values. `.env.local` is git-ignored. Vite reads it when the dev server starts, so **restart the dev
server** after changing it. Plain `http://` URLs are accepted only for `localhost`, `127.0.0.1`
and `[::1]`; anything else must be `https://`, with no path.

> **Never put a secret in a `VITE_*` variable.** Vite inlines every `VITE_*` value into the
> JavaScript bundle at build time, so anyone who opens the site can read it. That is fine for the
> URL and the publishable key. It is not fine for the secret key, the `service_role` key, a
> database password or an access token. Those never go in `.env.local`, CI or Cloudflare build
> variables for this app.

Until both variables are valid, `/login` and `/register` show a "Supabase isn't configured" card
that names what is missing or wrong. Without Supabase nobody can sign in, so every guarded page
(everything in the app shell) redirects to `/login`, and so does `/`. The dev-only `/design`
preview still works. See [auth.md](auth.md).

## 4. Production and preview builds (Cloudflare Workers Builds)

The values are **baked in at build time**, not read at runtime. Add both as build variables in the
Cloudflare dashboard, for production and for preview builds, then trigger a new build. Exact
steps: [deployment.md, section 5](deployment.md#5-environment-variables).

## 5. Auth settings to configure

In the dashboard, **Authentication** > **URL Configuration**:

- **Site URL**: the production address, `https://the-mirror.<account-subdomain>.workers.dev`
  (use your custom domain later, when there is one).
- **Redirect URLs** (an allow-list; add all of these):
  - `http://localhost:5173/**` for local development
  - `https://the-mirror.<account-subdomain>.workers.dev/**` for production
  - `https://*-the-mirror.<account-subdomain>.workers.dev/**` for pull request previews (the
    preview URL shape is in [deployment.md](deployment.md#6-preview-urls-for-pull-requests))

Sign-in uses the PKCE flow, so confirmation and reset links come back to the app with a code that
the client exchanges for a session. The confirmation link lands on `/login?verified=1`, which is
covered by the `/**` patterns above. Why PKCE has a cross-device caveat, and how to test sign-up
once a project exists: [auth.md](auth.md).

### Email delivery: the built-in SMTP limit

Supabase's built-in email service is meant for trying things out: it **only delivers to
addresses of members of your Supabase organization**, and it is rate-limited (roughly 2 emails
per hour). Sign-up confirmation emails to your friends will not arrive. Options:

1. **Custom SMTP** (recommended before inviting anyone): **Authentication** > **Emails** (SMTP
   settings). Resend and Brevo both have free tiers that are plenty for a small group.
2. **Turn off email confirmation for development**: **Authentication** > **Sign In / Providers**
   > **Email** > disable "Confirm email". Fine while it is just you; turn it back on before real
   > members join.

## 6. Free-tier behaviour to know about

- A free project is **paused after about 7 days without activity**. Open the dashboard and
  restore it (data is kept for a limited time, so do not leave it paused indefinitely). Regular
  use keeps it awake.
- The free plan allows **two active projects**.

### One project or two (dev and prod)?

|            | One project                                  | Two projects (dev + prod)                                         |
| ---------- | -------------------------------------------- | ----------------------------------------------------------------- |
| Free slots | Uses one, leaves one for anything else       | Uses both                                                         |
| Safety     | Experiments and migrations hit the real data | Try schema and policy changes on dev first                        |
| Effort     | One set of keys and auth settings            | Two sets of keys, two redirect lists, preview builds point at dev |
| Fits       | Before there is any real data                | Once real members and data exist                                  |

Starting with one and adding a dev project when the first migrations land is a reasonable middle
path. The code does not care: it only reads the two variables.

## 7. Security model

- **Row level security (RLS) is the only access boundary.** The publishable key is public, so
  anyone can call the API with it. Every table needs RLS enabled and policies written, and the UI
  hiding something is never protection.
- **An account is not a membership.** Signing up creates an account and nothing more. Seeing
  group data requires membership, which is granted through the proposal-and-vote flow, and RLS
  policies enforce that. A signed-in non-member must get no group data from the API.
- **Never use the secret or `service_role` key in the frontend**, in `VITE_*` variables, in
  tests, or in this repo. It bypasses RLS entirely.

## 8. Code layering

Only feature services may touch Supabase:

```text
routes / components / app  ->  hooks (TanStack Query)  ->  feature services  ->  src/lib/supabase
```

- `@/lib/supabase/*` and `@supabase/supabase-js` may be imported from `src/features/**/services/**`,
  `src/lib/**` and tests. ESLint (`no-restricted-imports`) rejects them in `src/routes/**`,
  `src/components/**` and `src/app/**`.
- Services turn failures into `AppError` (`src/lib/errors.ts`) so the UI gets a code and a
  user-safe message, never raw server text.
- Query defaults, retry rules and the query-key convention are in `src/lib/query/query-client.ts`.
- The client (`src/lib/supabase/client.ts`) is `null` when the environment is not configured;
  `getSupabase()` throws an `unconfigured` `AppError` instead.

## 9. Generating database types

`src/lib/supabase/database.types.ts` is written by hand in the generated shape to match the core
schema migration. The migration has been applied to the hosted database (see [database.md](database.md)),
and regenerating the file from it is optional and not done yet. To regenerate it:

```sh
SUPABASE_PROJECT_ID=<project reference> \
SUPABASE_ACCESS_TOKEN=<personal access token> \
npm run db:types
```

- **Project reference**: **Project Settings** > **General** > Reference ID (the `<ref>` in
  `https://<ref>.supabase.co`).
- **Access token**: dashboard > **Account** > **Access Tokens** > generate one. Pass it inline as
  above or export it in your shell for the session. Do **not** save it in `.env.local` or any
  file in this repo, and do not prefix it with `VITE_`.
- The script (`scripts/db-types.mjs`) runs the project-local CLI, formats the output with
  Prettier, and replaces the file **only if the CLI succeeds**. A failed run (no network, bad
  token) leaves the existing file untouched. It prints a friendly message when a variable is
  missing.

### About the CLI

The CLI is a devDependency (`supabase` 3.x). **It is optional for running the app**: you only
need it for `db:types` and (later) migrations. Known trade-off: its platform binary
(`@supabase/cli-<platform>`, about 120 MB on macOS arm64, about 145 MB on Linux x64, which is what CI and Workers Builds download) is downloaded by every `npm ci`,
including CI and Workers Builds, which makes installs slower and larger. If that starts to hurt,
move the CLI out of `devDependencies` and run it with `npx` on demand. Run it through `npm run supabase -- <args>`, which
(via `scripts/supabase.mjs`) sets `SUPABASE_HOME` to the git-ignored `.cache/supabase-home` and
turns off telemetry, the update notifier and keyring use, so nothing is written to `~/.supabase`.
Version 3 differs from older guides: the generated config is `supabase/config.jsonc` (not
`config.toml`) and `gen types` targets a hosted project with `--remote=<ref>` (not
`--project-id`). Commands that talk to the hosted project, such as `db push`, `db query` and
`migration list`, need `--remote` (for example `npm run supabase -- db push --remote`); without it the
CLI targets a local Docker stack, which this project does not use. `supabase/config.jsonc` holds only `env(...)` references, never secrets.

## 10. Troubleshooting

| What `/login` shows                  | Meaning                                                                                                                                                             |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| "Supabase isn't configured"          | One or both variables are unset or empty. Set them and restart the dev server or rebuild.                                                                           |
| "Supabase configuration looks wrong" | A value is present but unusable: URL not `https` (or has a path), or the key is not `sb_publishable_`.                                                              |
| "That looks like a secret key"       | A variable holds an `sb_secret_` key or a `service_role` JWT. Remove it, use the publishable key, and rotate the secret key in the dashboard if it was ever shared. |
