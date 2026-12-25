# Authentication

> Docs index: [README](../README.md#docs-index). Related: [architecture](architecture.md), [environment-setup](environment-setup.md), [decisions](decisions.md#d-22-authservice-interface-provider-driven-only-by-onauthstatechange).

Email and password accounts, backed by Supabase Auth. This page covers how it is built, the rules
the code follows, and how to test it. Setting up the Supabase project itself is in
[environment-setup.md](environment-setup.md).

> **Honest status:** nothing described here has been exercised against a real Supabase project yet. It
> has only been tested against a fake `AuthService` and against intercepted HTTP responses (the real
> Supabase service with the network mocked). Treat the first real sign-up as the real test; the
> checklist is in [Manual testing](#manual-testing-with-a-real-supabase-project).

An **account is not a membership.** Signing up creates an identity and nothing else. Joining a
group is a separate step (proposals and votes are not built yet); until it happens, a signed-in
person sees only "Waiting for approval" (see [the access gate](#the-access-gate-membership)).

## Code map

```
src/features/auth/
  index.ts                  public entry: AuthProvider, RequireAuth, PublicOnly, SignOutButton, useAuth, types
  forms.ts                  second entry, only for the lazy auth routes: LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm
  types/                    AuthUser, AuthStatus, AuthChangeEvent, SignInInput, SignUpInput, SignUpResult, RequestPasswordResetInput, UpdatePasswordInput
  services/                 the ONLY place that may import supabase-js or @/lib/supabase
    auth-service.ts           the AuthService interface
    supabase-auth-service.ts  the real implementation
    unconfigured-auth-service.ts  inert one, used when the env variables are missing
    auth-errors.ts            maps failures to our own copy (no server text, no enumeration)
    index.ts                  exports the `authService` singleton
  hooks/                    auth-context.ts, use-auth.ts
  components/               AuthProvider, RequireAuth, PublicOnly, LoginForm, RegisterForm, ForgotPasswordForm, ResetPasswordForm, SignOutButton
src/lib/safe-next.ts        the redirect-target sanitiser
```

Everything outside `services/` talks to the `AuthService` interface (through `useAuth()`), never
to Supabase. Two ESLint rules enforce the boundaries: Supabase is importable only from
`services/` (and `src/lib/`), and code outside a feature may import only its public entries,
`@/features/auth` and `@/features/auth/forms`, never `services`, `components`, `hooks` or `types`
(files inside the feature import each other freely). No Supabase type leaves the services: the app sees
`AuthUser { id, email, displayName }` and `AuthStatus = 'loading' | 'authenticated' | 'unauthenticated'`.

## Flows

**Sign-up.** `RegisterForm` calls `signUp({ email, password, displayName })`. The service passes
the name as `user_metadata.display_name` and sets `emailRedirectTo` to
`<origin>/login?verified=1`. Two outcomes:

- `confirmation_required` (the usual case): the form is replaced by "Check your email".
- `signed_in` (confirmation switched off for development): a session exists straight away, the
  provider announces it, and `PublicOnly` redirects.

### The waiting list needs a confirmed email

Only accounts whose email is confirmed (`auth.users.email_confirmed_at is not null`) appear on the
waiting list or can be proposed or admitted, so an address nobody owns can never be let in. The rule
is `public.waiting_account_ids()`, used by `waiting_accounts()`, `propose_member()` and
`admin_admit_member()` (see [database.md](database.md#access-and-security-migrations)); the email
itself is never returned. This depends on **Confirm email** staying on. The local stack
(`supabase/config.jsonc`) has it on, with a minimum password length of 8 and secure password change
on; the hosted project needs the same three settings by hand (the owner checklist in
[deployment.md](deployment.md#owner-checklist-supabase-auth-settings-for-the-hosted-project)). Locally,
confirmation emails arrive in the Mailpit inbox of `supabase start` (not a real mailbox).

The display name never falls back to the email: with no name in the metadata a person is "Member".
The header avatar and the composer preview read the name from the profile, so a rename shows at once.
On the waiting screen, "Your friends will see you as {name}" uses the sign-up name, which is the
profile name until admitted (nobody can rename before then).

**Password reset.** Three parts, all public:

1. **Request.** `/login` has a "Forgot password?" link to `/forgot-password`. The form asks for an
   email and calls `requestPasswordReset`, which runs `resetPasswordForEmail` with
   `redirectTo = <origin>/reset-password`. After every submit the form shows the same sentence,
   "If an account exists for that email, a reset link is on its way.", whatever the request did.
   Nothing from the server is shown or logged, so the form reveals nothing about accounts. A
   malformed address is still caught by the form's own validation, which reveals nothing either.
2. **Link.** The email link opens `/reset-password`. The client exchanges the link's PKCE code for
   a session on page load (`detectSessionInUrl`), the same mechanism as email confirmation, which
   is why the link works only in the browser that asked for it. The exchange emits
   `PASSWORD_RECOVERY`, which the service passes on and `AuthProvider` records as `passwordRecovery`
   (the user id is kept in `sessionStorage` for this tab, so a reload keeps working, and cleared on
   sign-out, on a different user, or once the password is changed). This is the one place where a
   session is not an ordinary sign-in, so the reset route sits **outside** `PublicOnly`. Otherwise
   `PublicOnly` would send the new session straight to `/home` before the form could show.
3. **Set.** With a recovery session, the page shows "Set a new password" and "Confirm password", using the
   same rules as sign-up (`resetPasswordSchema` shares the password rule with `registerSchema`). A
   mismatch is caught before anything is sent. On success the page calls `updatePassword`
   (`updateUser({ password })`), shows "Password updated" for about 1.5 seconds, and navigates to
   `/home` (replacing the reset page in history). The person stays signed in.

A signed-in person who did not arrive through a link (they typed the address, or a session was left
open) sees "Use the reset email" and a "Forgot password" button instead of the form, so a left-open
session cannot change the password from here. If the `PASSWORD_RECOVERY` event were ever missed (it
is emitted once, during the code exchange), the person lands on that same card, which fails safe:
they request a new link.

Without a session, `/reset-password` says "Link expired or invalid" and links to
`/forgot-password` ("Request a new link"). A link that has been used, has expired, or is opened in
another browser lands there. A **reload** of the page after the exchange still works, because the
session is stored; the link itself is single-use.

**Confirmation.** The link in the email opens `/login?verified=1`. If it is opened in the same
browser that started the sign-up, the client exchanges the code for a session and the person is
signed in (and `PublicOnly` moves them on). Anywhere else, `/login` shows a note: "If you confirmed
your email on another device, sign in here."

**Sign-in.** `signIn({ email, password })`. On success nothing happens in the form: the session
change arrives through `onChange`, the provider updates, and `PublicOnly` redirects to the
sanitised `next` (or `/home`).

**Sign-out.** The "Sign out" button on the Profile page calls `signOut()`. The resulting
`SIGNED_OUT` event clears the TanStack Query cache, and `RequireAuth` redirects to `/login`.
If the network is down, revoking the session on the server fails, so the service falls back to
`signOut({ scope: 'local' })`. supabase-js clears the stored session first and only then sends
`POST /logout?scope=local`, so offline that call still returns a network error even though this
device is already signed out. The service therefore accepts a network error from the local call
only after confirming with `getSession()` that no session is stored any more (it does not just
assume), and `signOut()` then resolves. Any other error from the local call is thrown, and the
person stays signed in. The server-side session stays valid until it expires or is revoked later
(for example by signing out again when online, or from another device).

**Session expiry.** Supabase refreshes tokens in the background. If refreshing fails for good
(revoked session, expired refresh token) the client emits `SIGNED_OUT`, which follows the same
path as a manual sign-out. `TOKEN_REFRESHED` is ignored: same user, nothing to update.

**Cross-tab.** The session lives in localStorage and Supabase broadcasts changes between tabs. A
sign-out in one tab becomes `SIGNED_OUT` in the others, which clear their cache and redirect. A
sign-in in one tab shows up as `SIGNED_IN` in the others. Supabase also re-sends `SIGNED_IN` for
the same user when a tab regains focus; the provider ignores it when the user has not changed.

## How `AuthProvider` works

It is driven only by `service.onChange(callback)`. There is deliberately no separate `getSession()`
call: the first event is `INITIAL` (Supabase's `INITIAL_SESSION`), so `status` is `loading` until
then and every guard waits instead of redirecting too early.

- The callback never awaits another Supabase call. The client holds an internal lock while it runs
  callbacks, so awaiting one there deadlocks. The Supabase service maps events synchronously.
- `queryClient.clear()` runs on `SIGNED_OUT` and when the user id changes (one account replacing
  another in a tab). It does not run on token refresh or on a repeated event for the same user.
  The cache never outlives the person it was fetched for.
- The context value is memoised, state updates are skipped when nothing changed, and the
  subscription is removed on unmount, so it is safe under React StrictMode (which mounts twice in
  development).

## Route guards and the `next` rules

`RequireAuth` and `PublicOnly` are layout routes (they render `<Outlet />`):

| Guard           | Wraps                                                  | Loading                        | Wrong state                                                             |
| --------------- | ------------------------------------------------------ | ------------------------------ | ----------------------------------------------------------------------- |
| `RequireAuth`   | the app shell (home, progress, update, profile, ghost) | full-page loading, no redirect | signed out: `/login?next=<path+search>` (no `next` for `/` and `/home`) |
| `RequireAccess` | the same pages, inside `RequireAuth`                   | full-page loading              | not a member (and not the Ghost): "Waiting for approval", no redirect   |
| `RequireAdmin`  | `/ghost`, inside `RequireAccess`                       | a loading state                | not the Ghost: renders nothing                                          |
| `PublicOnly`    | `/login`, `/register` and `/forgot-password`           | full-page loading, no redirect | signed in: the sanitised `next`, else `/home`                           |

`/reset-password` is public and deliberately outside `PublicOnly` (see [Password reset](#flows)):
it shows the form when there is a session, and the "link expired" card when there is not.

`/design` (development only), the `/` redirect and the 404 page are not guarded. Guards are a
convenience for the user interface, **not a security boundary**: anything sensitive is protected by
row level security in the database, which a modified client cannot bypass.

`next` is attacker-controlled input (anyone can send a link with `?next=...`), so `safeNext` in
`src/lib/safe-next.ts` accepts only a same-origin relative path and otherwise returns `/home`:

- must start with a single `/`; rejects `//...` (protocol-relative), `/\...`, any backslash, any
  scheme (`https:`, `javascript:`, `data:`), control characters and newlines;
- percent-decodes repeatedly (up to four rounds) and re-checks, so `/%2f%2fhost`, `%252f` and
  `/%5chost` do not slip through;
- parses the input against a fake origin, which **resolves dot segments** (`/.//host`,
  `/a/..//host` and `/%2e//host` all parse to the pathname `//host`), and then judges the
  _resulting string_, not the input: the output must start with a single `/`, not `//` or `/\`,
  and must stay on the fake origin;
- rejects paths that resolve to `/login` or `/register` (dots, case, trailing slash and encoding
  normalised), which would loop;
- rejects anything over 2048 characters;
- finally re-validates its own output: sanitising the result again must change nothing, otherwise
  the default is used.

Tests cover the known dot-segment bypasses and run a property-style check (output is always
same-origin, never starts with `//` or `/\`, and is stable under another pass) over a long list of
hostile inputs. This is defence in depth; it does not claim every possible browser URL quirk is
covered, which is why `next` is only ever used as an in-app router path and never as a full URL.

The login and register pages carry a valid `next` across to each other, so a person redirected from
`/progress` who decides to register still ends up on `/progress`.

## The access gate (membership)

Being signed in is not being in the group ([D-10](decisions.md#d-10-registration-model-an-account-is-not-a-membership)).
After sign-in, `RequireAccess` (in `src/features/access/`) asks the database two yes/no questions
through the functions `is_member()` and `is_admin()` (`select`ing no table: a signed-in non-member
can read only their own profile, see [database.md](database.md#who-can-do-what)):

| Answer              | What the person gets                                                                  |
| ------------------- | ------------------------------------------------------------------------------------- |
| member              | the app shell                                                                         |
| admin (the Ghost)   | the app shell too: the Ghost is never a member, so it must not wait                   |
| neither             | "Waiting for approval": calm copy, no group data, a "Check again" button and sign out |
| unknown yet         | a full-page loading state; nothing of the shell is rendered                           |
| the question failed | an error with a retry and sign out, and no shell                                      |

Details:

- The answer is cached per user with TanStack Query (`accessKeys.me(userId)`). A member's answer is
  fresh for five minutes; a waiting person's for ten seconds, so returning to the tab or pressing
  "Check again" asks again and admission shows up without signing in again. The auth provider clears
  the cache on sign-out and when the user changes.
- A failed background refresh keeps the last known answer, so a member is not thrown out by one
  failed request. The gate fails closed: anything that is not a literal `true` counts as "no".
- Without Supabase configuration nobody can sign in, so the gate steps aside and asks nothing.
- This is a convenience for the interface. Row level security stays the real boundary: a non-member
  gets no group data from the API whatever the interface shows. Neither answer ever comes from
  `user_metadata`.
- Not yet exercised against a real signed-in session (the tests use a fake service, and the service
  has a test against a mocked client).

## Errors and user enumeration

Messages come from our own copy in `auth-errors.ts` and `src/lib/errors.ts`; server text is never
shown, so nothing about the database or the server leaks.

- **Sign-in:** wrong password, unknown email, banned account and every other credential failure
  produce the same sentence ("That email and password combination didn't work."). The one exception
  is an unconfirmed email, which Supabase only reports after the password has been verified.
- **Sign-up:** an address that already has an account gets the same "Check your email" result as a
  new one. With confirmation on, Supabase already hides duplicates. With confirmation off it
  returns an error instead; the service turns `user_already_exists` / `email_exists` into the same
  `confirmation_required` result.
- **Password reset:** the request form always shows the same sentence, so an unknown address, a
  failed request and a real one look identical. The reset page's copy comes from `auth-errors.ts`:
  an expired or already-used link ("That reset link has expired. Request a new one."), a weak
  password, or reusing the current password. Anything else gets the neutral update message.
- **Rate limiting** shows "Slow down a little. Try again in a minute." (`rate_limited`), and
  network failures show a connection message.

Tradeoff to know about: with confirmation off (development), the duplicate address obviously
doesn't get an email, so the "check your email" message is a small fib. That is acceptable for
development; production keeps confirmation on.

## Passwords

Minimum 8 characters, maximum 72 **bytes** (bcrypt, which Supabase uses, ignores everything after
byte 72; counting bytes means a password of 37 two-byte characters is rejected instead of silently
truncated). Passwords are never trimmed (spaces are legitimate) and are not re-validated at
sign-in, so older passwords keep working if the rules change. Email is trimmed and lower-cased
before it is sent. The form shows a live hint ("5 more to go.") that applies the same rules as the validation
(characters for the minimum, bytes for the maximum, so it says "2 bytes over the 72-byte limit."
rather than "That will do." for a multi-byte password), and a mismatch error on the confirm field.
If Supabase itself rejects a password (too short, too common, found in a breach list), the form
shows one neutral message, "That password isn't acceptable. Pick a longer, less common one.",
because the reason varies with the project's settings. Server-side, set the minimum password length in the Supabase dashboard
(**Authentication** > **Sign In / Providers** > **Email**) to at least 8 to match.

## Roles: what must never come from `user_metadata`

`user_metadata` (where `display_name` lives) can be edited by the signed-in user themselves with
`supabase.auth.updateUser`. So:

- `displayName` is **display-only**. Never use it for authorisation, uniqueness or identity.
- A role such as the **Ghost** must come from a database table protected by row level security (or
  from `app_metadata`, which only the server can write), never from `user_metadata`. The `/ghost`
  route is behind `RequireAdmin`, which asks the database (`is_admin()`) and shows nothing to
  anyone else; that UI check is a courtesy on top of the database's own rules.

## Security notes

- Supabase keeps the session in **localStorage**, so any cross-site scripting (XSS) bug would let a
  script read the tokens. Defences: no `dangerouslySetInnerHTML`, no raw HTML from users or the
  server, a strict Content Security Policy (none yet; see [deployment.md](deployment.md#known-limitations)), and keeping
  third-party scripts out. This is the standard trade-off of a static single-page app with no
  server of its own.
- **PKCE** is the flow used for email links. The link carries a one-time code that is only useful
  together with a secret verifier stored in the browser that started the flow, so a stolen or
  forwarded link is not enough to take over the account. The cost is the cross-device caveat: if
  someone signs up on a laptop and taps the link on their phone, the phone has no verifier and
  cannot complete the exchange. They land on `/login?verified=1`, see the note, and sign in with
  their password. That is why the note exists.
- Only the publishable key is in the bundle (the build fails if a secret-looking key is present;
  see [environment-setup.md](environment-setup.md)).

## PWA

The service worker never caches `*.supabase.co` (API, auth and storage requests) and never stores
navigations that carry `?code=` (the PKCE confirmation and recovery redirects); it has no runtime
caching at all, and `scripts/check-dist.mjs` enforces that. See [pwa.md](pwa.md).

## Not built yet

- **One-time codes (OTP) / magic links.** Possible later; the `AuthService` interface is the place
  to add them.
- Social login, proposals and votes, and the Ghost's admin UI are all separate work.

## Testing

Tests never touch Supabase. They use `FakeAuthService` (`src/test/fake-auth-service.ts`), which
implements `AuthService` and has a controllable `emit(event, user)`:

```tsx
const service = new FakeAuthService(null) // null: signed out. Pass TEST_USER to start signed in.
render(
  <TestProviders service={service} queryClient={new QueryClient()}>
    <RouterProvider router={router} />
  </TestProviders>,
)
act(() => service.emit('SIGNED_IN', TEST_USER)) // simulate a session change
service.signIn.mockRejectedValueOnce(new AppError('auth')) // make a call fail
```

`isConfigured` on `TestProviders` switches between the real forms and the "not configured" card
without mocking any module. The Supabase service itself is tested at the `getSupabase` boundary
with a small structural fake in `supabase-auth-service.test.ts` (error mapping, display-name
fallback, event mapping). The Vitest environment is always unconfigured.

## Manual testing with a real Supabase project

Not possible until a project exists (see [environment-setup.md](environment-setup.md)). Then:

1. Set the two variables in `.env.local` and restart `npm run dev`.
2. The local stack has **Confirm email** on, so a new account stays off the waiting list until its
   link is opened (read the message in the local Mailpit inbox). On a hosted project you may
   turn it off for quick iteration (**Authentication** > **Sign In / Providers** > **Email**), but
   accounts then never appear on the waiting list. Turn it back on before inviting anyone.
3. With confirmation on, check: the "Check your email" state; the link opening in the same browser
   (signed in) and a different one (the verified note, then sign in); registering the same address
   twice (identical result); wrong password (generic message); sign-out in one tab signing out the
   other; a deleted user's session ending on the next refresh; `/progress` while signed out going to
   `/login?next=%2Fprogress` and back after signing in.
4. Check **Redirect URLs** include `http://localhost:5173/**`, or confirmation links are rejected.
   Password reset needs `<origin>/reset-password` in the same list (the wildcard above covers it in
   development; add the production origin before launch).
5. Password reset, end to end: request a reset for a real address and check the email arrives
   and that the neutral message appears for an unknown address too. Open the link in the same
   browser (the new-password form shows), set a password, check the success message and the
   move to `/home`, then sign out and sign in with the new password. Open the same link again:
   it should say the link has expired. Open the link in a different browser: it should say the
   link is invalid. None of this has been run against a real project yet.

## Developing without Supabase

With no environment variables the provider uses the inert `unconfiguredAuthService`: `INITIAL`
arrives with no user, and sign-in, sign-up and sign-out reject with an `unconfigured` error.
`RequireAuth` therefore sends every guarded URL (and `/`) to `/login`, which shows the "Supabase
isn't configured" card. `/design` still works in development, which is the way to look at
components without a backend.
