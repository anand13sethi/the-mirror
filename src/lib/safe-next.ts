/**
 * Where to send someone after they sign in. The `next` query parameter is attacker-controlled
 * (anyone can craft a link), so only same-origin, in-app paths are accepted. Everything else
 * falls back to `DEFAULT_NEXT`. Never put an unsanitised `next` into a redirect.
 */
export const DEFAULT_NEXT = '/home'

const MAX_LENGTH = 2048
// Where `next` must never point: sending someone back to the page they are leaving is a loop.
const AUTH_PATHS = new Set(['/login', '/register'])
const BASE = 'http://safe-next.invalid'
// Control characters (including tab and newline), DEL and backslashes are never legitimate.
// eslint-disable-next-line no-control-regex
const FORBIDDEN_CHARS = /[\u0000-\u001f\u007f\\]/

function decodeFully(value: string): string | undefined {
  let current = value
  // Decode repeatedly so double-encoded tricks (%252f%252f) are seen for what they are.
  for (let i = 0; i < 4; i += 1) {
    let next: string
    try {
      next = decodeURIComponent(current)
    } catch {
      return undefined
    }
    if (next === current) return current
    current = next
  }
  return undefined
}

/** True if `path` can only ever be read as a path on this app's own origin. */
function isSameOriginPath(path: string): boolean {
  if (!path.startsWith('/') || path.startsWith('//') || path.startsWith('/\\')) return false
  if (FORBIDDEN_CHARS.test(path)) return false
  try {
    return new URL(path, BASE).origin === BASE
  } catch {
    return false
  }
}

/** One pass of sanitising. The result still has to survive `safeNext`'s re-validation. */
function sanitise(raw: string): string | undefined {
  if (raw === '' || raw.length > MAX_LENGTH) return undefined
  if (FORBIDDEN_CHARS.test(raw)) return undefined
  // Must be a path: one leading slash. This also rules out schemes (`https:`, `javascript:`) and
  // protocol-relative URLs (`//evil.example`).
  if (!isSameOriginPath(raw)) return undefined

  const decoded = decodeFully(raw)
  if (decoded === undefined) return undefined
  if (FORBIDDEN_CHARS.test(decoded) || decoded.startsWith('//')) return undefined

  let url: URL
  try {
    url = new URL(raw, BASE)
  } catch {
    return undefined
  }
  if (url.origin !== BASE) return undefined

  // Parsing resolves dot segments, so `/.//evil.example` becomes the pathname `//evil.example`.
  // Build the final string first and judge that, not the input.
  const result = `${url.pathname}${url.search}${url.hash}`
  if (!isSameOriginPath(result)) return undefined

  // The path as it would read once fully decoded and with dot segments resolved. It must stay a
  // single-slash same-origin path, and must not be one of the auth pages (a redirect loop).
  const decodedPath = decodeFully(url.pathname)
  if (decodedPath === undefined || FORBIDDEN_CHARS.test(decodedPath)) return undefined
  let resolved: URL
  try {
    resolved = new URL(decodedPath, BASE)
  } catch {
    return undefined
  }
  if (resolved.origin !== BASE || resolved.pathname.startsWith('//')) return undefined
  if (AUTH_PATHS.has(resolved.pathname.toLowerCase().replace(/\/+$/, ''))) return undefined

  return result
}

/**
 * Returns a safe in-app path (with search and hash), or `DEFAULT_NEXT`. The output is always a
 * same-origin path that does not start with `//` or `/\`, and sanitising it again changes nothing.
 */
export function safeNext(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return DEFAULT_NEXT
  const first = sanitise(raw)
  if (first === undefined) return DEFAULT_NEXT
  // Re-validate the output: it must be stable under another round of sanitising, so nothing
  // that parsing changed can turn it into something else when it is used.
  if (sanitise(first) !== first) return DEFAULT_NEXT
  return first
}

/** True if the (already-sanitised) path is just the default landing page. */
function isLanding(path: string): boolean {
  return path === '/' || path === DEFAULT_NEXT
}

/**
 * `/login` or `/register`, carrying a sanitised `next` when it points somewhere other than the
 * default landing page.
 */
export function authPath(base: '/login' | '/register', rawNext: string | null | undefined): string {
  const next = safeNext(rawNext)
  return isLanding(next) ? base : `${base}?next=${encodeURIComponent(next)}`
}
