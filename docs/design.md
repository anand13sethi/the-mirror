# Design system

> Docs index: [README](../README.md#docs-index). Related: [visual-review](visual-review.md), [product-notes](product-notes.md), [decisions](decisions.md#d-12-light-theme-only).

The look of The Mirror comes from the anonymized wireframe, [wireframes/the-mirror-wireframes.html](wireframes/the-mirror-wireframes.html). Every token below was copied from that file's CSS. When the app and the wireframe disagree, the wireframe wins; compare them with the screenshot tooling in [visual-review.md](visual-review.md).

Stack: Tailwind CSS v4 (`@tailwindcss/vite`, no `tailwind.config`), shadcn/ui components (Radix flavour, hand-restyled), `class-variance-authority`, `lucide-react` icons, `sonner` toasts, Inter Variable self-hosted via `@fontsource-variable/inter`.

All tokens live in [`src/styles/globals.css`](../src/styles/globals.css). Components use the token utilities (`bg-card`, `text-muted-foreground`, `shadow-card`, ...) and avoid raw hex values.

## Colour tokens

| Wireframe             | CSS variable                                   | Value                 | Used for                                                                                                     |
| --------------------- | ---------------------------------------------- | --------------------- | ------------------------------------------------------------------------------------------------------------ |
| `--bg`                | `--background`                                 | `#f4f5f7`             | Page background                                                                                              |
| `--surface`           | `--card`, `--popover`                          | `#ffffff`             | Cards, popovers, secondary buttons                                                                           |
| `--surface2`          | `--muted`, `--secondary`                       | `#f0f1f3`             | Subtle fills                                                                                                 |
| `--ink`               | `--foreground`                                 | `#17191f`             | Text, toast background                                                                                       |
| `--muted`             | `--muted-foreground`                           | `#777d89`             | Secondary text, eyebrow, subtitle                                                                            |
| `--line`              | `--border`, `--input`                          | `#e4e6ea`             | Borders, dividers, skeleton                                                                                  |
| `--accent`            | `--primary`, `--ring`                          | `#5b63e6`             | Primary button, focus ring                                                                                   |
| `--accent2`           | `--accent`                                     | `#e9eaff`             | Tag background, empty-state icon                                                                             |
| (`.tag` colour)       | `--accent-foreground`                          | `#5459c2`             | Text on `--accent` (4.93:1, AA)                                                                              |
| `--danger`            | `--destructive`                                | `#bd4545`             | Destructive button, errors                                                                                   |
| `--good`              | `--success`                                    | `#16845b`             | Success pill text                                                                                            |
| `.pill.green`         | `--success-soft`                               | `#e6f5ee`             | Success pill background                                                                                      |
| `--warn`              | `--warning`                                    | `#a56818`             | Warning pill text                                                                                            |
| `.pill.amber`         | `--warning-soft`                               | `#fff2df`             | Warning pill background                                                                                      |
| (derived, see below)  | `--destructive-soft`                           | `#fbeaea`             | Destructive pill / error icon background                                                                     |
| `.pill`               | `--pill`, `--pill-foreground`                  | `#f1f2f5` / `#676d78` | Neutral pill                                                                                                 |
| `.notice`             | `--notice`, `--notice-foreground`              | `#f1f2ff` / `#5359b7` | Soft indigo callout                                                                                          |
| `.sidebar`            | `--sidebar`                                    | `#111318`             | Navigation sidebar background                                                                                |
| `.nav button`         | `--sidebar-foreground`                         | `#aeb2be`             | Sidebar text                                                                                                 |
| `.nav .active/:hover` | `--sidebar-accent` (+ `-foreground` `#ffffff`) | `#262936`             | Sidebar active / hover item                                                                                  |
| `.sidebar-bottom`     | `--sidebar-border`                             | `#2c303b`             | Sidebar divider                                                                                              |
| `.brand small`        | `--sidebar-muted-foreground`                   | `#9297a5`             | Sidebar secondary text                                                                                       |
| `.sidebar-bottom`     | `--sidebar-footer-foreground`                  | `#9ca1ae`             | Sidebar footer text                                                                                          |
| `.ghostlabel`         | `--sidebar-label-foreground`                   | `#9b9eaa`             | Sidebar small uppercase label                                                                                |
| (focus ring)          | `--sidebar-ring`                               | `#a9adff`             | Focus ring on the dark sidebar (the brand mark's outline colour; the default indigo is too dim on `#111318`) |

`--destructive-soft` is the one value not in the wireframe (it has no red pill); it is a pale tint of `--destructive`. For text and border contrast on white, six tokens were darkened after the wireframe copy: `--muted-foreground` is `#686e79`, `--input` `#8f949f`, `--success` `#11734e`, `--warning` `#8a570f`, `--destructive` `#a83838` and `--accent-foreground` `#5459c2`. The table above still shows the wireframe values for those six; `globals.css` is the source of truth. Soft backgrounds are unchanged, and the theme is light only. Touch targets have a 44px minimum height (`min-h-11`): every `Button` size, the `icon` size, the bottom-nav links and the check-in workout options. Avatar palette (background / initials): indigo `#dcdcff` / `#454bc0`, peach `#f7e7d8` / `#94613a`, green `#e4f0e9` / `#38785a`, purple `#eee5f6` / `#78549a` (`--avatar-*`, `bg-avatar-indigo text-avatar-indigo-foreground`, ...).

## Type scale

Font: Inter Variable (falls back to the wireframe's system stack). Base is 15px / 1.45.

| Element     | Size                        | Weight | Tracking  | Notes                      |
| ----------- | --------------------------- | ------ | --------- | -------------------------- |
| `h1`        | 25px, 30px from `sm` upward | 700    | `-0.04em` | Margin 5px 0               |
| `h2`        | 18px                        | 700    | `-0.02em` | Margin-bottom 14px         |
| `h3`        | 15px                        | 700    |           | Margin-bottom 7px          |
| body        | 15px                        | 400    |           |                            |
| `.eyebrow`  | 10px, uppercase             | 800    | `0.12em`  | Muted. Tailwind `@utility` |
| `.subtitle` | 13px                        | 400    |           | Muted. Tailwind `@utility` |
| stat value  | 27px (23px on phones)       | 800    | `-0.05em` | Not a component yet        |

Headings are styled by element in `@layer base`, so a plain `<h1>` is already correct. Use `eyebrow` and `subtitle` as class names.

## Breakpoints, radii, shadows

Breakpoints. The wireframe is desktop-first (`max-width: 900px` / `640px`); Tailwind is mobile-first (`min-width`), so each threshold is one pixel higher. Only two exist; Tailwind's defaults (`lg`, `xl`, `2xl`) are removed on purpose.

| Name | Min width | Wireframe equivalent | Layout                        |
| ---- | --------- | -------------------- | ----------------------------- |
| base | 0         | `max-width: 640px`   | Phone: bottom nav, no sidebar |
| `sm` | 641px     | above 640px          | Tablet: sidebar visible       |
| `md` | 901px     | above 900px          | Desktop: full grids           |

Radii (`--radius` is the control radius): `rounded-sm` 7px (tag), `rounded-md` 10px (inputs), `rounded-lg` 12px (buttons, notice), `rounded-xl` 18px (cards; 15px on phones), `rounded-2xl` 22px (modals), `rounded-full` (pills, avatars).

Shadows: `shadow-card` `0 2px 8px rgba(20,24,40,.025)`, `shadow-modal` `0 14px 40px rgba(20,24,40,.09)`, `shadow-primary` (primary button's indigo glow) `0 5px 14px rgba(91,99,230,.2)`.

## Layout tokens and z-index scale

Plain CSS variables in `:root` (`globals.css`), used with arbitrary-value utilities such as `max-w-(--content-max-width)` and `z-(--z-topbar)`.

| Variable                 | Value                                | Used for                                                       |
| ------------------------ | ------------------------------------ | -------------------------------------------------------------- |
| `--content-max-width`    | `1120px`                             | Page content width cap (`PageContainer`)                       |
| `--sidebar-width`        | `250px`                              | Sidebar from `md` (901px) up                                   |
| `--sidebar-width-sm`     | `205px`                              | Sidebar between `sm` and `md` (641-900px); hidden below `sm`   |
| `--topbar-height`        | `76px`                               | Topbar from `sm` up                                            |
| `--topbar-height-mobile` | `62px`                               | Topbar on phones                                               |
| `--toast-offset-bottom`  | `64px` + safe area, `24px` from `sm` | Toast gap from the bottom edge, clearing `BottomNav` on phones |

| z-index          | Value | Layer                         |
| ---------------- | ----- | ----------------------------- |
| `--z-topbar`     | 5     | Sticky topbar                 |
| `--z-mobile-nav` | 10    | Phone bottom navigation       |
| `--z-modal`      | 20    | Modals and dialogs (none yet) |
| `--z-toast`      | 30    | Toasts, skip link             |

Our own code sets no z-index outside this scale; a new layer gets a new step in it. The one third-party exception is sonner, whose stylesheet hardcodes `z-index: 999999999` on the toaster and has no prop for it. `Toaster` overrides that with an inline `zIndex: var(--z-toast)` style, so toasts sit on the scale too (the per-toast stacking values sonner sets inside the toaster are local to it). Radix portals (future dialogs and menus) must use `--z-modal` the same way.

The shell uses `100dvh` (`min-h-dvh`, `h-dvh`) so mobile browser toolbars don't cut it off, and the bottom nav adds `env(safe-area-inset-bottom)` (the viewport meta has `viewport-fit=cover`).

## Components

In `src/components/ui/` (shadcn-style, restyled to the wireframe):

| Component  | Variants / parts                                                                                                                                                                                                                                   |
| ---------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`   | `variant`: `default` (glow), `secondary` (white + border), `ghost`, `destructive`. `size`: `default`, `sm`, `icon`. `asChild` renders a link with button styles.                                                                                   |
| `Card`     | `Card`, `CardHeader`, `CardTitle`, `CardDescription`, `CardContent`, `CardFooter`                                                                                                                                                                  |
| `Badge`    | `variant`: `neutral`, `success`, `warning`, `destructive` (pills) and `tag` (uppercase indigo label)                                                                                                                                               |
| `Avatar`   | `name` (initials, label, colour), optional `src`, `tone`, `size`: `default` (34px), `lg` (58px). Colour is chosen from `name` by `getAvatarTone` in `src/lib/avatar.ts`.                                                                           |
| `Notice`   | Soft indigo callout, `role="note"`                                                                                                                                                                                                                 |
| `Input`    | Wireframe `.formrow` field: white, 1px border, 10px radius (`rounded-md`, the "inputs" radius token), 11px padding. 16px text on phones so iOS doesn't zoom on focus, 15px from `sm`. Indigo border and outline on focus, red when `aria-invalid`. |
| `Label`    | 12px bold, sits above the field (the wireframe's `.formrow label`)                                                                                                                                                                                 |
| `Skeleton` | Pulsing placeholder (animation off with reduced motion)                                                                                                                                                                                            |
| `Toaster`  | sonner, dark pill at the bottom centre, lifted above the phone `BottomNav` by `--toast-offset-bottom` (24px from `sm` up). Mounted once in `App`.                                                                                                  |

In `src/components/common/`: `LoadingState` (skeleton lines, `role="status"`, screen-reader label), `EmptyState` (icon, title, description, action slot), `ErrorState` (`role="alert"`, optional retry button), `FormField` (label + `Input` + hint + error, wires `htmlFor`, `aria-invalid` and `aria-describedby`), `FormAlert` (`role="alert"` form-level error), `SubmitButton` (disabled with a spinner and a pending label), `FullPageLoading`, `OfflineBanner` (a `role="status"` strip driven by `useOnlineStatus` in `src/hooks/`; rendered by `AppShell` and `CenteredPage`, takes no space while online).

`src/routes/design.tsx` is a preview of all of the above at `/design`. It is registered only when `import.meta.env.DEV` is true, so it is not in production builds. Forms are built with react-hook-form and zod; see [auth.md](auth.md).

Layout (`src/components/layout/`, `src/components/navigation/`): `AppShell` (sidebar, topbar, `<main id="main">`, skip link, focus moves to the page heading after navigation), `Sidebar`, `Topbar` (breadcrumb comes from the route's `handle.title`), `BottomNav`, `PageHeader` (eyebrow, title, subtitle, actions slot), `PageContainer`, `CenteredPage` / `AuthLayout` (pages outside the shell), `BrandMark`. Navigation items live only in `nav-items.ts`. Pages are lazy modules in `src/routes/`; the route tree and route metadata (`handle: { title }`) are in `src/app/router.tsx`.

The secondary button is white with a border (the wireframe's `.btn.secondary`), while shadcn's `--secondary` token is the grey fill. We kept both: `Button variant="secondary"` does not use `bg-secondary`. When pasting shadcn code that says `bg-secondary`, decide which one is meant.

## Brand assets

`public/logo.svg` is the wireframe's brand mark: an outlined rounded square with an "M". It is transparent with light strokes (`#a9adff`, `#c4c7ff`), so it is meant for dark backgrounds. `BrandMark` always draws it on the sidebar colour, so it works on light pages too. The install icons (`pwa-*.png`, maskable and Apple variants, `favicon.ico`) are generated from `public/pwa-icon.svg`; see [pwa.md](pwa.md). `public/favicon.svg` is the same mark on a `#111318` fill so it stays visible on light browser tabs.

## Voice and copy

Dry, self-deprecating, never mean. The app teases; it doesn't shame. Examples from the wireframe:

- "A little progress beats another elaborate excuse."
- "Leg day done. Stairs are now an optional extreme sport."
- "You are all caught up. Suspicious."
- "Reaction added. Your standards remain low."
- "Missing data is shown as missing, never silently treated as zero." (plain wording wins when the user needs facts)

Errors and empty states can joke, but must still say what happened and what to do next.

## Light only, and adding dark mode later

Only light is defined. There is no theme provider or toggle. To add dark mode later: add a `.dark { ... }` block in `globals.css` that overrides the variables in `:root`, add `@custom-variant dark (&:is(.dark *));`, and a provider that toggles the `dark` class on `<html>`. Components only use token utilities, so they follow automatically; check the avatar and soft-pill tokens by eye.

## Adding a shadcn component

The shadcn CLI is not a dependency (it pulls in about 170 packages). Run it on demand, keeping its npm cache inside the repo (`.cache/` is gitignored and ignored by ESLint; `npm_config_cache` makes nested npm processes use it too) so nothing lands in your home directory. Delete `.cache/` when you are done:

```sh
npm_config_cache=./.cache/npm npm exec --yes --cache ./.cache/npm --package=shadcn@4.24.1 -- shadcn add dialog --dry-run   # preview
npm_config_cache=./.cache/npm npm exec --yes --cache ./.cache/npm --package=shadcn@4.24.1 -- shadcn add dialog
```

`components.json` points it at `src/components/ui` and `src/styles/globals.css`. After adding, check:

1. It did not overwrite `globals.css` tokens or the existing components (read the diff).
2. Replace default shadcn colours and radii with the tokens above (`rounded-xl` for cards, `rounded-lg` for controls, `bg-card`, `border-border`); no raw hex or `neutral-*`/`zinc-*`.
3. New dependencies are pinned exactly (`.npmrc` has `save-exact`). Animated overlays (dialog, popover) need `tw-animate-css`: install it and add `@import 'tw-animate-css';` below the Tailwind import.
4. Pasted code may use `lg:`, `xl:` or `2xl:` classes. Those breakpoints are removed here, so such classes silently produce no CSS. Rewrite them with `sm`/`md` semantics.
5. `npm run lint`, `typecheck`, `test`, and compare against the wireframe with `npm run screenshots`.

The Prettier Tailwind plugin sorts class names (also inside `cn()` and `cva()`); run `npm run format`.

## Deferred

- A future Content-Security-Policy needs `style-src` allowances for the inline styles that sonner and Radix inject.
