// Post-build guard for Cloudflare Workers static assets: run after `npm run build`.
// Routing relies on `assets.not_found_handling: "single-page-application"` in wrangler.jsonc.
// A catch-all `_redirects` rule is unnecessary there and can hijack real JS/CSS files.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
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

// PWA: manifest, icons, service worker, and the "never cache API or auth traffic" guarantees.
// Deliberately pragmatic string checks on the generated sw.js, not a parser: the aim is to catch
// a config change that adds runtime caching or a Supabase URL, not to model Workbox's output.
const manifestPath = join(dist, 'manifest.webmanifest')
if (!existsSync(join(dist, 'sw.js'))) errors.push('dist/sw.js is missing')
if (!existsSync(manifestPath)) {
  errors.push('dist/manifest.webmanifest is missing')
} else {
  try {
    const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'))
    for (const field of ['name', 'start_url', 'display']) {
      if (!manifest[field]) errors.push(`manifest.webmanifest is missing "${field}"`)
    }
    const icons = Array.isArray(manifest.icons) ? manifest.icons : []
    const purposes = (icon) => (icon.purpose ?? 'any').split(/\s+/)
    if (!icons.some((i) => i.sizes === '192x192' && purposes(i).includes('any'))) {
      errors.push('manifest.webmanifest needs a 192x192 "any" icon')
    }
    if (!icons.some((i) => i.sizes === '512x512' && purposes(i).includes('any'))) {
      errors.push('manifest.webmanifest needs a 512x512 "any" icon')
    }
    if (!icons.some((i) => purposes(i).includes('maskable'))) {
      errors.push('manifest.webmanifest needs a maskable icon')
    }
    for (const icon of icons) {
      if (!existsSync(join(dist, icon.src))) {
        errors.push(`manifest icon ${icon.src} is missing from dist/`)
      }
    }
  } catch (error) {
    errors.push(`manifest.webmanifest could not be parsed: ${error.message}`)
  }
}

if (existsSync(join(dist, 'sw.js'))) {
  const sw = readFileSync(join(dist, 'sw.js'), 'utf8')
  // The app's own `vendor-supabase-<hash>.js` chunk is legitimately in the precache list.
  if (/supabase/i.test(sw.replaceAll(/vendor-supabase-[\w-]+\.js/g, ''))) {
    errors.push('dist/sw.js mentions supabase: the worker must never touch API or auth traffic')
  }
  // The only route may be the navigation fallback; any other registerRoute means runtime caching.
  const routes = sw.match(/\.registerRoute\(/g) ?? []
  if (routes.length !== 1 || !sw.includes('NavigationRoute')) {
    errors.push(
      `dist/sw.js must register exactly one NavigationRoute and no runtime caching routes (found ${routes.length} registerRoute calls)`,
    )
  }
  // A default or catch handler would turn every request into a cached or synthesized response.
  if (/setDefaultHandler|setCatchHandler/.test(sw)) {
    errors.push('dist/sw.js sets a default or catch handler: only the navigation route is allowed')
  }
  if (/clientsClaim/.test(sw)) {
    errors.push('dist/sw.js claims clients: updates must be applied only by the Reload prompt')
  }
}

const indexHtml = existsSync(join(dist, 'index.html'))
  ? readFileSync(join(dist, 'index.html'), 'utf8')
  : ''
const manifestLinks = indexHtml.match(/<link[^>]+rel=["']manifest["'][^>]*>/g) ?? []
if (manifestLinks.length !== 1) {
  errors.push(
    `dist/index.html must reference the manifest exactly once (found ${manifestLinks.length})`,
  )
}

// Secret scan: VITE_* values are public, so a key that must stay private can never be in dist/.
// The app's own detection code legitimately contains the words "sb_secret_" and "service_role",
// so this looks for key-shaped values (long suffixes, decodable JWTs), not for those words.
const TEXT_FILE = /\.(?:js|mjs|css|html|json|map|txt|webmanifest|svg)$/i
const SECRET_PATTERNS = [
  { name: 'Supabase secret key (sb_secret_...)', pattern: /sb_secret_[A-Za-z0-9_-]{8,}/ },
  { name: 'Supabase personal access token (sbp_...)', pattern: /sbp_[A-Za-z0-9]{20,}/ },
]
const JWT_PATTERN = /eyJ[A-Za-z0-9_-]{5,}\.(eyJ[A-Za-z0-9_-]{5,})\.[A-Za-z0-9_-]{5,}/g

function jwtRole(payload) {
  try {
    return JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')).role
  } catch {
    return undefined
  }
}

function* walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* walk(path)
    else if (TEXT_FILE.test(entry.name)) yield path
  }
}

for (const file of walk(dist)) {
  const text = readFileSync(file, 'utf8')
  const rel = file.slice(dist.length + 1)
  for (const { name, pattern } of SECRET_PATTERNS) {
    if (pattern.test(text)) errors.push(`dist/${rel} contains a ${name}`)
  }
  for (const match of text.matchAll(JWT_PATTERN)) {
    if (jwtRole(match[1]) === 'service_role') errors.push(`dist/${rel} contains a service_role JWT`)
  }
}

if (errors.length > 0) {
  console.error(`check:dist failed:\n${errors.map((e) => `  - ${e}`).join('\n')}`)
  process.exit(1)
}
console.log('check:dist ok')
