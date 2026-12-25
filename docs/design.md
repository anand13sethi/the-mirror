# Design system

> Docs index: [README](../README.md#docs-index). Related: [visual-review](visual-review.md), [product-notes](product-notes.md), [decisions](decisions.md#d-39-the-paper-and-ink-redesign).

The Mirror looks like a quiet, editorial paper: warm off-white surfaces, ink-dark moments, a serif for the words that matter and a sans for everything you operate. It is mobile-first and light only. The aim is premium through restraint: whitespace, tonal changes, type and soft shadows instead of borders, gradients, rings or confetti. The first design (an indigo, dashboard-style wireframe in [wireframes/](wireframes/)) is superseded; see [D-39](decisions.md#d-39-the-paper-and-ink-redesign).

Stack: Tailwind CSS v4 (`@tailwindcss/vite`, no `tailwind.config`), shadcn-style components on `radix-ui`, `class-variance-authority`, `lucide-react` icons, `sonner` toasts, Inter Variable (`@fontsource-variable/inter`) and Newsreader Variable (`@fontsource-variable/newsreader`), both self-hosted.

All tokens live in [`src/styles/globals.css`](../src/styles/globals.css). Components use the token utilities (`bg-card`, `text-muted-foreground`, `bg-ink`, `shadow-card`, ...) and avoid raw hex values.

## Colour tokens

The palette is the owner's brief. Two text tones are darker than the brief so small text reaches WCAG AA (checked with a script, not by eye).

| Name          | Variable                                    | Value                       | Used for                                                                                                                                          |
| ------------- | ------------------------------------------- | --------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------- |
| Paper         | `--paper`, `--background`                   | `#f7f7f2`                   | Page background                                                                                                                                   |
| Outer         | `--outer`                                   | `#dfe1dc`                   | Desktop backdrop behind the page                                                                                                                  |
| Surface       | `--surface`, `--card`, `--popover`          | `#fcfcf8`                   | Cards, sheets, popovers, inputs                                                                                                                   |
| Soft          | `--soft`, `--muted`, `--secondary`          | `#e9ebe3`                   | Tonal panels, secondary buttons, pills, media placeholders                                                                                        |
| Ink           | `--ink`, `--foreground`, `--primary`        | `#252a27`                   | Text, primary button, sidebar, pill navigation, check-in surface                                                                                  |
| Divider       | `--divider`, `--border`                     | `#d2d6cd`                   | Hairlines, only where they help                                                                                                                   |
| Moss          | `--moss`                                    | `#687560`                   | Progress dots, success, the quiet accent                                                                                                          |
| Clay          | `--clay`, `--clay-text` (`#8a5646` as text) | `#9c6555`                   | Warm accent and the notification dot                                                                                                              |
| Blue          | `--blue`, `--ring`                          | `#596781`                   | Focus ring, notice callouts                                                                                                                       |
| Brass         | `--brass`                                   | `#c8ab76`                   | Very sparingly, and only on ink (tonight's label, the dot on a notice)                                                                            |
| Muted text    | `--muted-foreground`                        | `#5f665f` (brief `#747b75`) | Secondary text: 5.5:1 on paper, 4.9:1 on surface and soft. The brief's `#747b75` is kept as `--muted-soft`, for decoration (dots, hairlines) only |
| Field outline | `--input`                                   | `#80877c`                   | Form fields need 3:1 (WCAG 1.4.11), unlike dividers                                                                                               |

Status tones (`--success`, `--warning`, `--destructive` and their `-soft` backgrounds) are muted to fit the palette and all pass AA as text. Meaning is always in the words as well as the colour (for example "Target met" and "2 to go", "Complete" and "Incomplete"); there is no red-and-green anywhere, and the private body trends use no good-or-bad colour at all. Avatars use four tones (`moss`, `clay`, `blue`, `brass`), picked from the name by `getAvatarTone` in `src/lib/avatar.ts`.

The dark surfaces (sidebar, pill navigation, the check-in card) share the ink and have their own `--sidebar-*` text tones. Once today's check-in is saved the card turns `--checkin-done` (a deep moss), quietly.

## Type

Body is Inter at 15px/1.5. Newsreader (`font-display`) carries the greeting, page titles, `h2`, big numbers on Progress and the post quote. Headings are styled by element in `@layer base`, so a plain `<h1>` is already right.

| Element     | Size                     | Weight | Tracking   | Notes                        |
| ----------- | ------------------------ | ------ | ---------- | ---------------------------- |
| `h1`        | `clamp(30px, 6vw, 42px)` | 500    | `-0.025em` | Serif                        |
| `h2`        | 22px                     | 500    | `-0.015em` | Serif                        |
| `h3`        | 15px                     | 600    |            | Sans                         |
| body        | 15px                     | 400    |            | 14 to 16px in components     |
| `.subtitle` | 14px                     | 400    |            | Muted. A Tailwind `@utility` |
| `.eyebrow`  | 11px, uppercase          | 600    | `0.1em`    | Muted. Used sparingly        |

Nothing important is below 11px; metadata is 12 to 13px. Text sizes are fixed pixels, so the layout is built to survive browser page zoom (reflow), not a font-size-only setting; cards use `min-height`, never a fixed height, so large text grows them instead of clipping.

## Breakpoints, radii, shadows, motion

Tailwind is mobile-first. Only two breakpoints exist (the defaults `lg`, `xl` and `2xl` are removed on purpose):

| Name | Min width | Layout                                                                           |
| ---- | --------- | -------------------------------------------------------------------------------- |
| base | 0         | Phone: compact header, floating pill navigation, one column                      |
| `sm` | 641px     | Tablet: no sidebar, pill navigation stays, two columns where they read well      |
| `md` | 901px     | Desktop: dark 220px sidebar, content up to 1120px, the pill navigation is hidden |

Radii: `rounded-sm` 8px, `md` 12px, `lg` 14px (controls), `xl` 20px, `2xl` 28px, `rounded-card` `24px 24px 24px 10px` (the signature surface: one tighter corner), `rounded-pill` (fully round). Shadows are soft: `shadow-card`, `shadow-float` (the pill navigation), `shadow-modal` (sheets and the viewer).

Motion is 150 to 220ms, on colour and opacity (sheets also rise 14px). Nothing loops, counts up, pulses or celebrates. `prefers-reduced-motion: reduce` turns every animation and transition off globally.

## Layout tokens and z-index scale

| Variable                | Value                                        | Used for                            |
| ----------------------- | -------------------------------------------- | ----------------------------------- |
| `--content-max-width`   | `1120px`                                     | Page content cap (`PageContainer`)  |
| `--gutter`              | `20px`, `clamp(28px, 4.5vw, 52px)` from `sm` | Side padding of the page and header |
| `--sidebar-width`       | `220px`                                      | Sidebar from `md`                   |
| `--topbar-height`       | `64px`                                       | Compact header                      |
| `--pill-nav-*`          | `318px` wide, `52px` high, `10px` gap        | The floating pill navigation        |
| `--toast-offset-bottom` | pill + gap + safe area, `24px` from `md`     | Toasts sit above the pill           |

| z-index          | Value | Layer                    |
| ---------------- | ----- | ------------------------ |
| `--z-topbar`     | 5     | Sticky header            |
| `--z-mobile-nav` | 10    | Pill navigation          |
| `--z-modal`      | 20    | Sheets, popovers, viewer |
| `--z-toast`      | 30    | Toasts, skip link        |

Our code sets no z-index outside this scale. The shell uses `100dvh`, and the pill navigation and sheets add `env(safe-area-inset-bottom)` (the viewport meta has `viewport-fit=cover`).

## Components

In `src/components/ui/` (shadcn-style, hand-restyled):

| Component                    | Notes                                                                                                                                                                                                      |
| ---------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`                     | `variant`: `default` (ink), `secondary` (soft), `ghost`, `destructive`, `inverse` (paper on a dark surface). `size`: `default` (44px), `sm`, `icon`. All are at least 44px tall. `asChild` renders a link. |
| `Card`                       | A `surface` (soft shadow, no border); `variant="soft"` is a tonal panel instead                                                                                                                            |
| `Badge`                      | `neutral`, `success`, `warning`, `destructive` pills and `tag`. Meaning is in the words                                                                                                                    |
| `Avatar`                     | Initials in one of four tones, `name`, optional `src`, `size`                                                                                                                                              |
| `Notice`                     | Quiet blue-grey callout, `role="note"`                                                                                                                                                                     |
| `Input`, `Textarea`, `Label` | 1px field outline at 3:1, 16px text on phones so iOS does not zoom, blue focus ring                                                                                                                        |
| `Sheet`                      | A Radix dialog: a bottom sheet on phones, a centred panel (540 or 680px) from `sm` up. Traps focus, closes on Escape and outside tap, locks scroll, **returns focus to what opened it**                    |
| `Popover`                    | The reaction picker. Radix gives it focus handling for free                                                                                                                                                |
| `Skeleton`, `Toaster`        | Skeleton stops pulsing with reduced motion. Toasts are small and calm, above the pill                                                                                                                      |

`Sheet` and the fullscreen photo viewer open from ordinary buttons rather than a Radix `Trigger`, and Radix only returns focus to a trigger. [`use-return-focus.ts`](../src/components/ui/use-return-focus.ts) remembers the opener (falling back to the last thing pressed, because Safari does not focus a button on click) and focuses it again on close.

In `src/components/common/`: `LoadingState`, `EmptyState`, `ErrorState` (`role="alert"`, optional retry), `FormField`, `FormAlert`, `SubmitButton`, `FullPageLoading`, `OfflineBanner`.

Shell (`src/components/layout/`, `src/components/navigation/`): `AppShell` (skip link, `<main id="main">`, focus moves to the new page's heading after navigation), `Topbar` (logo and wordmark on the left, the bell and the profile avatar on the right; on desktop the sidebar carries the brand), `Sidebar`, `BottomNav` (the floating pill), `PageHeader`, `PageContainer`, `CenteredPage`, `BrandMark`. Navigation lives only in `nav-items.ts`: Home, Progress, Update, Profile, **all equal**: Update is an ordinary item, not a call to action. The Ghost sees Home, Members (its console) and Profile. The active item is marked by colour, a tiny dot and `aria-current="page"`; every icon has an accessible name; every target is at least 44px.

`src/routes/design.tsx` is a preview of the primitives at `/design`, registered only when `import.meta.env.DEV` is true.

## The screens

- **Home**: a quiet header; the greeting beside tonight's check-in; the week's progress beside the condensed leaderboard on one surface; a line about the circle only when something needs the viewer; then the feed, which carries the most visual weight.
- **Feed posts**: a photo post is a tall card and a text-only post is half as tall (minimum heights, so large text grows a card instead of clipping it). A photo post is a portrait-friendly crop with the text, reactions, comments and audience in a lower overlay and a visible "Tap to view"; tapping the photo opens the original fullscreen (scroll lock, Escape, outside tap or close button, focus restored). A text-only post is a soft colour field with the text set as a two-line quote, so it never looks like a missing photo. Reactions open in a popover; comments, ratings and delete open in a sheet. Every post has a quiet audience line.
- **Progress**: "Progress without the spreadsheet." This week so far, then the private body check-in and trends, then the check-in history. Body numbers are private to the person and never in any ranking.
- **Update**: "Leave a little evidence." Three modes as pills (Update, Showing Off, Metrics), a live preview beside the form on desktop and below it on phones. A photo is optional everywhere except Showing Off.
- **Profile**: kept simple on purpose: who you are, "Invite someone good.", and the account (status and sign-out). A Notifications section opens the same settings as the bell. No roast, visibility or body-metric panels.

## Brand assets

The mark is "reflection": two balanced mirrored arcs and a thin central line, round caps, no enclosing circle, no gradient. `BrandMark` (`src/components/layout/BrandMark.tsx`) draws it in `currentColor`, so it works dark on paper, pale on the sidebar, at 24 to 28px. The install icons (`pwa-*.png`, maskable and Apple variants, `favicon.ico`) are generated from `public/pwa-icon.svg`; see [pwa.md](pwa.md). `public/favicon.svg` is the mark on the ink.

## Voice and copy

Dry, self-deprecating, never mean. The app teases behaviour, excuses and inconsistency, and never bodies, health conditions, appearance or missing body data. Examples: "A little progress beats another elaborate excuse.", "Close the loop.", "Invite someone good.", "Saved. One less thing to negotiate with yourself.". Toasts are short and calm ("Logged for Tuesday."): no confetti, no streak animation. Errors and empty states can joke, but must still say what happened and what to do next.

## Accessibility checklist for new UI

- Interactive things are real `button`s and `a`s, at least 44px tall (`min-h-11`), with an accessible name when they hold only an icon (decorative icons are `aria-hidden`).
- Meaning is never colour alone. Progress values are readable by a screen reader as a sentence ("Sleep: 5 of 7 nights with 7 hours of sleep or more. 2 to go.").
- Small text uses `--muted-foreground`, never `--muted-soft`. Brass only on ink.
- Anything that opens over the page is a `Sheet`, `Popover` or the media viewer, so it gets focus trap, Escape and focus return. Do not expand content inline in the feed: cards keep their size.
- Nothing animates for longer than 220ms or loops.

## Light only, and adding dark mode later

Only light is defined. To add dark mode later: add a `.dark { ... }` block in `globals.css` that overrides the variables in `:root`, add `@custom-variant dark (&:is(.dark *));`, and a provider that toggles the `dark` class on `<html>`. Components only use token utilities, so they follow; check the avatar and soft tones by eye.

## Adding a shadcn component

The shadcn CLI is not a dependency (it pulls in about 170 packages). Run it on demand, keeping its npm cache inside the repo (`.cache/` is gitignored and ignored by ESLint) so nothing lands in your home directory. Delete `.cache/` when you are done:

```sh
npm_config_cache=./.cache/npm npm exec --yes --cache ./.cache/npm --package=shadcn@4.24.1 -- shadcn add dialog --dry-run   # preview
npm_config_cache=./.cache/npm npm exec --yes --cache ./.cache/npm --package=shadcn@4.24.1 -- shadcn add dialog
```

After adding, check: it did not overwrite `globals.css` tokens or existing components; its colours and radii are replaced with the tokens above (no raw hex, no `neutral-*`); new dependencies are pinned exactly; it does not use `lg:`, `xl:` or `2xl:` (removed here); and the result passes lint, typecheck and tests, and looks right in the preview harness ([visual-review.md](visual-review.md)). The Prettier Tailwind plugin sorts class names; run `npm run format`.

## Deferred

- The Content-Security-Policy keeps `style-src 'unsafe-inline'` for the inline styles that sonner and Radix inject. Dropping it needs nonces, which a static host cannot issue.
