# Visual review

> Docs index: [README](../README.md#docs-index). Related: [design](design.md), [wireframes](wireframes/README.md), [decisions](decisions.md#d-17-screenshot-tooling-with-a-project-local-chromium).

UI changes are reviewed against the anonymized wireframe ([wireframes/](wireframes/)). A local screenshot script captures both the wireframe and the running app at phone, tablet and desktop widths so they can be compared side by side. It is local-only: it is not part of CI and there are no end-to-end tests.

Supported on macOS and Linux (the install script uses a POSIX `VAR=value command` assignment). On Linux the headless shell may need system libraries; installing them (`playwright install-deps`) is a system-level change and is deliberately not scripted here.

## First-time setup

```sh
npm install
npm run screenshots:install
```

This downloads only the headless Chromium shell plus ffmpeg (about 213 MiB) **inside the project**, into `node_modules/playwright-core/.local-browsers`, by setting `PLAYWRIGHT_BROWSERS_PATH=0`. Nothing is installed globally and nothing is written to `~/Library/Caches` or `~/.cache`. `npm install` / `npm ci` alone never download a browser.

A from-scratch `npm ci` or `npm install` (or deleting `node_modules`) removes the browser, so run `npm run screenshots:install` again afterwards.

## Usage

```sh
# Wireframe only: no server needed
npm run screenshots -- --target wireframe

# App: start the dev server in one terminal...
npm run dev
# ...and capture in another
npm run screenshots -- --target app

# Both (default). Wireframe shots are always written first.
npm run screenshots
```

Options (all optional):

| Option       | Default                                                    | Description                                                |
| ------------ | ---------------------------------------------------------- | ---------------------------------------------------------- |
| `--target`   | `both`                                                     | `app`, `wireframe` or `both`                               |
| `--base-url` | `http://localhost:5173`                                    | Where the app is served (`npm run preview` uses port 4173) |
| `--routes`   | `/login,/register,/home,/progress,/update,/profile,/ghost` | Comma list of app routes                                   |
| `--widths`   | `390,768,1280`                                             | Comma list of viewport widths (phone, tablet, desktop)     |
| `--out`      | `.screenshots`                                             | Output folder; must be inside `.screenshots/`              |

Example: `npm run screenshots -- --target app --routes /,/home --widths 390`

If the app is not reachable the script prints a one-line hint and exits with code 1. If Chromium is missing it tells you to run `npm run screenshots:install`.

## Output

Full-page PNGs at device scale factor 1, with animations disabled for stable captures. Phone widths (under 768) use an 844 px tall viewport, wider ones 800 px.

```text
.screenshots/
  wireframe/<page>-<width>.png   # pages: home, progress, group, profile, ghost
  app/<route-slug>-<width>.png   # "/" -> root, "/home" -> home
  tmp/                           # temp files of the browser process
```

`.screenshots/tmp` is wiped at the start of every run, so profiles left behind by killed runs do not accumulate. It is always safe to delete.

Compare `wireframe/home-390.png` with `app/home-390.png`, and so on.

## Known capture artifacts

- In full-page captures at phone widths the fixed bottom nav is drawn mid-page, over the content.
- At desktop widths the sticky `100vh` sidebar ends at the viewport height instead of running down the page.

These are screenshot artifacts, not layout bugs, in both the wireframe and the app.

The wireframe asks for the Inter font but does not bundle it, so its screenshots can differ between machines with and without Inter installed. The app will self-host Inter.

## Privacy

The repository is public. `.screenshots/` is gitignored; never commit screenshots, and never commit any that contain personal data (real names, photos, emails). The wireframe in the repo is anonymized; keep it that way.
