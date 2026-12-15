// Local-only screenshot tool for visual review (see docs/visual-review.md). Not used by CI.
//
// Captures the anonymized wireframe (file:// URL, no server needed) and/or the running app at
// several viewport widths so they can be compared side by side.
//
// Isolation: Playwright's Chromium lives inside node_modules (PLAYWRIGHT_BROWSERS_PATH=0) and
// temp files are redirected into the gitignored `.screenshots/tmp`. Both are set below, before
// Playwright is imported, so nothing is read from or written to global browser caches.
//
// Usage: npm run screenshots -- [--target app|wireframe|both] [--base-url <url>]
//          [--routes /login,/home] [--widths 390,768,1280] [--out .screenshots]

import { mkdirSync, rmSync } from 'node:fs'
import { isAbsolute, join, relative, resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'

const DEFAULT_ROUTES = [
  '/login',
  '/register',
  '/home',
  '/progress',
  '/update',
  '/profile',
  '/ghost',
]
const DEFAULT_WIDTHS = [390, 768, 1280]
const DEFAULT_BASE_URL = 'http://localhost:5173'
const DEFAULT_OUT = '.screenshots'
const WIREFRAME_PAGES = ['home', 'progress', 'group', 'profile', 'ghost']
const TARGETS = ['app', 'wireframe', 'both']
const NAV_TIMEOUT_MS = 15_000

const root = join(import.meta.dirname, '..')
const wireframeFile = join(root, 'docs', 'wireframes', 'the-mirror-wireframes.html')

// Keep every browser/temp artifact inside the project. Must happen before importing playwright.
// The temp folder is recreated on every run so profiles left behind by killed runs don't pile up.
const screenshotsDir = join(root, '.screenshots')
const tmpDir = join(screenshotsDir, 'tmp')
rmSync(tmpDir, { recursive: true, force: true })
mkdirSync(tmpDir, { recursive: true })
process.env.PLAYWRIGHT_BROWSERS_PATH = '0'
process.env.TMPDIR = tmpDir

class UserError extends Error {}

function parseArgs(argv) {
  const options = {
    target: 'both',
    baseUrl: DEFAULT_BASE_URL,
    routes: DEFAULT_ROUTES,
    widths: DEFAULT_WIDTHS,
    out: DEFAULT_OUT,
  }
  const flags = new Set(['--target', '--base-url', '--routes', '--widths', '--out'])
  for (let i = 0; i < argv.length; i++) {
    let [flag, value] = argv[i].split(/=(.*)/s)
    if (!flags.has(flag)) throw new UserError(`Unknown option: ${argv[i]}`)
    if (value === undefined) value = argv[++i]
    if (!value) throw new UserError(`Missing value for ${flag}`)
    switch (flag) {
      case '--target':
        if (!TARGETS.includes(value))
          throw new UserError(`--target must be one of: ${TARGETS.join(', ')}`)
        options.target = value
        break
      case '--base-url':
        options.baseUrl = parseBaseUrl(value)
        break
      case '--routes':
        options.routes = splitList(value).map((r) => (r.startsWith('/') ? r : `/${r}`))
        break
      case '--widths':
        options.widths = splitList(value).map(Number)
        if (options.widths.some((w) => !Number.isInteger(w) || w < 200 || w > 4000)) {
          throw new UserError('--widths must be a comma list of integers between 200 and 4000')
        }
        break
      case '--out':
        options.out = value
        assertOutInsideScreenshots(value)
        break
    }
  }
  return options
}

function parseBaseUrl(value) {
  let url
  try {
    url = new URL(value)
  } catch {
    throw new UserError(`--base-url is not a valid URL: ${value}`)
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    throw new UserError(`--base-url must be an http(s) URL: ${value}`)
  }
  return value.replace(/\/+$/, '')
}

// Output may only be written inside <repo>/.screenshots/ (the gitignored folder).
function assertOutInsideScreenshots(value) {
  const rel = relative(screenshotsDir, resolve(root, value))
  if (rel === '..' || rel.startsWith(`..${sep}`) || isAbsolute(rel)) {
    throw new UserError('--out must be inside .screenshots/')
  }
}

const splitList = (value) =>
  value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean)

const viewportFor = (width) => ({ width, height: width < 768 ? 844 : 800 })

const routeSlug = (route) =>
  route.replace(/^\/+|\/+$/g, '').replace(/[^a-zA-Z0-9]+/g, '-') || 'root'

// Wait for two animation frames so layout and sticky/fixed elements settle.
const settle = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        globalThis.requestAnimationFrame(() => globalThis.requestAnimationFrame(resolve))
      }),
  )

const NO_MOTION_CSS = '*,*::before,*::after{animation:none!important;transition:none!important}'

async function newPage(browser, width) {
  const context = await browser.newContext({
    viewport: viewportFor(width),
    deviceScaleFactor: 1,
    reducedMotion: 'reduce',
  })
  return { context, page: await context.newPage() }
}

async function captureWireframe(browser, widths, outDir, written) {
  const dir = join(outDir, 'wireframe')
  mkdirSync(dir, { recursive: true })
  const url = pathToFileURL(wireframeFile).href
  for (const width of widths) {
    const { context, page } = await newPage(browser, width)
    try {
      await page.goto(url)
      await page.addStyleTag({ content: NO_MOTION_CSS })
      for (const id of WIREFRAME_PAGES) {
        await page.evaluate((pageId) => globalThis.navigate(pageId), id)
        await settle(page)
        const file = join(dir, `${id}-${width}.png`)
        await page.screenshot({ path: file, fullPage: true })
        written.push(file)
      }
    } finally {
      await context.close()
    }
  }
}

async function assertAppReachable(baseUrl) {
  try {
    await fetch(baseUrl, { signal: AbortSignal.timeout(5000) })
  } catch {
    throw new UserError(
      `App not reachable at ${baseUrl}. Start it with \`npm run dev\` (or \`npm run preview\`) first`,
    )
  }
}

async function captureApp(browser, { baseUrl, routes, widths }, outDir, written) {
  await assertAppReachable(baseUrl)
  const dir = join(outDir, 'app')
  mkdirSync(dir, { recursive: true })
  for (const width of widths) {
    const { context, page } = await newPage(browser, width)
    try {
      for (const route of routes) {
        await page.goto(baseUrl + route, { waitUntil: 'networkidle', timeout: NAV_TIMEOUT_MS })
        await page.addStyleTag({ content: NO_MOTION_CSS })
        await settle(page)
        const file = join(dir, `${routeSlug(route)}-${width}.png`)
        await page.screenshot({ path: file, fullPage: true })
        written.push(file)
      }
    } finally {
      await context.close()
    }
  }
}

async function launchBrowser() {
  const { chromium } = await import('playwright')
  try {
    return await chromium.launch()
  } catch (error) {
    if (String(error?.message).includes("Executable doesn't exist")) {
      throw new UserError('Chromium is not installed. Run `npm run screenshots:install` first')
    }
    throw error
  }
}

async function main() {
  const options = parseArgs(process.argv.slice(2))
  const outDir = resolve(root, options.out)
  mkdirSync(outDir, { recursive: true })
  const written = []
  let failure = null

  const browser = await launchBrowser()
  try {
    if (options.target !== 'app') {
      await captureWireframe(browser, options.widths, outDir, written)
    }
    if (options.target !== 'wireframe') {
      try {
        await captureApp(browser, options, outDir, written)
      } catch (error) {
        failure = error
      }
    }
  } finally {
    await browser.close()
  }

  if (written.length > 0) {
    console.log(`Wrote ${written.length} screenshot(s):`)
    for (const file of written) console.log(`  ${relative(root, file)}`)
  }
  if (failure) throw failure
}

try {
  await main()
} catch (error) {
  if (error instanceof UserError) {
    console.error(error.message)
  } else {
    console.error(error)
  }
  process.exit(1)
}
