/* global document -- these run in the page, inside page.evaluate */
// Local-only: screenshots of the signed-in screens through the dev preview (/preview.html), which
// renders the real routes with sample data (see src/dev/preview.tsx). Needs `npm run dev` running
// and `npm run screenshots:install` done once. Output goes to the gitignored .screenshots/preview.
//
// Usage: node scripts/preview-screenshots.mjs [--base-url http://localhost:5173]
//          [--pages /home,/progress?x=1] [--widths 320,375,430,768,1280] [--viewport] [--tag name]
// A page may carry preview flags after "?" (checked=1, empty=1, members=1, nobody=1).
// --viewport captures only the first screen instead of the full page.

import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const out = join(root, '.screenshots', 'preview')
mkdirSync(join(root, '.screenshots', 'tmp'), { recursive: true })
process.env.PLAYWRIGHT_BROWSERS_PATH = '0'
process.env.TMPDIR = join(root, '.screenshots', 'tmp')
mkdirSync(out, { recursive: true })

const args = process.argv.slice(2)
const option = (name, fallback) => {
  const index = args.indexOf(name)
  return index >= 0 ? args[index + 1] : fallback
}
const baseUrl = option('--base-url', 'http://localhost:5173')
const pages = option('--pages', '/home,/progress,/update,/profile').split(',')
const widths = option('--widths', '320,375,430,768,1280').split(',').map(Number)
const tag = option('--tag', '')
const viewportOnly = args.includes('--viewport')

const { chromium } = await import('playwright')
const browser = await chromium.launch()
for (const width of widths) {
  const context = await browser.newContext({
    viewport: { width, height: width < 768 ? 844 : 900 },
    reducedMotion: 'reduce',
  })
  const page = await context.newPage()
  const problems = []
  page.on('pageerror', (error) => problems.push(`pageerror: ${error.message}`))
  page.on('console', (message) => {
    if (message.type() === 'error') problems.push(`console: ${message.text()}`)
  })
  for (const spec of pages) {
    const [path, query = ''] = spec.split('?')
    const url = `${baseUrl}/preview.html?p=${encodeURIComponent(path)}${query ? `&${query}` : ''}`
    await page.goto(url, { waitUntil: 'networkidle' })
    await page.waitForSelector('h1', { timeout: 15_000 }).catch(() => undefined)
    await page.evaluate(() => document.fonts.ready)
    await page.waitForTimeout(500)
    const slug = `${path.replace(/^\/+/, '').replace(/[^a-z0-9]+/gi, '-') || 'root'}${query ? `-${query.replace(/[^a-z0-9]+/gi, '-')}` : ''}`
    const file = join(out, `${tag ? `${tag}-` : ''}${slug}-${width}.png`)
    await page.screenshot({ path: file, fullPage: !viewportOnly })
    // Horizontal overflow is a layout bug at any width: report it.
    const overflow = await page.evaluate(
      () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
    )
    console.log(`${file}${overflow > 0 ? `  (horizontal overflow ${overflow}px)` : ''}`)
  }
  if (problems.length) console.log(`  [${width}px] ${[...new Set(problems)].join('\n  ')}`)
  await context.close()
}
await browser.close()
