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
