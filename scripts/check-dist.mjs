// Post-build guard for Cloudflare Workers static assets: run after `npm run build`.
// Routing relies on `assets.not_found_handling: "single-page-application"` in wrangler.jsonc.
// A catch-all `_redirects` rule is unnecessary there and can hijack real JS/CSS files.
import { existsSync, readFileSync } from 'node:fs'
import { join, resolve } from 'node:path'

const root = join(import.meta.dirname, '..')
const dist = join(root, 'dist')

if (!existsSync(dist)) {
  console.error('dist/ not found - run `npm run build` first')
  process.exit(1)
}

const errors = []

for (const file of ['index.html', '_headers', 'robots.txt']) {
  if (!existsSync(join(dist, file))) errors.push(`dist/${file} is missing`)
}

// Relative or absolute-URL source (e.g. `/* ...` or `https://x.dev/* ...`) that matches everything.
const redirects = join(dist, '_redirects')
if (existsSync(redirects)) {
  const catchAll = readFileSync(redirects, 'utf8')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
    .filter((line) =>
      (line.split(/\s+/)[0] ?? '').replace(/^https?:\/\/[^/]+/i, '').startsWith('/*'),
    )
  if (catchAll.length > 0) errors.push(`dist/_redirects has a catch-all rule: ${catchAll[0]}`)
}

// wrangler.jsonc is JSON with comments and trailing commas: strip both, keeping string contents.
const configPath = join(root, 'wrangler.jsonc')
if (!existsSync(configPath)) {
  errors.push('wrangler.jsonc is missing')
} else {
  const text = readFileSync(configPath, 'utf8')
    .replace(/("(?:\\.|[^"\\])*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, (_, str) => str ?? '')
    .replace(/("(?:\\.|[^"\\])*")|,(?=\s*[}\]])/g, (_, str) => str ?? '')
  try {
    const assets = JSON.parse(text).assets ?? {}
    if (assets.not_found_handling !== 'single-page-application') {
      errors.push('wrangler.jsonc assets.not_found_handling must be "single-page-application"')
    }
    if (resolve(root, assets.directory ?? '') !== dist) {
      errors.push('wrangler.jsonc assets.directory must resolve to dist/')
    }
  } catch (error) {
    errors.push(`wrangler.jsonc could not be parsed: ${error.message}`)
  }
}

if (errors.length > 0) {
  console.error(`check:dist failed:\n${errors.map((e) => `  - ${e}`).join('\n')}`)
  process.exit(1)
}
console.log('check:dist ok')
