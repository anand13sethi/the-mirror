// Documentation hygiene check (`npm run docs:check`, also run in CI). Dependency-free.
//
// 1. Every relative markdown link in README.md, supabase/README.md, .github/pull_request_template.md
//    and docs/**/*.md points at an existing file, and a `#anchor` (own file or target file) matches a
//    heading in it. External links are not fetched.
// 2. The npm scripts table in README.md and the scripts in package.json list the same names.
// 3. No absolute home-directory paths (`/Users/<name>/`, `/home/<name>/`) in those files.
//
// Known limitations (cheap checker, not a markdown parser):
// - Anchors come from headings only (GitHub-style slugs, duplicates suffixed `-1`, `-2`); explicit
//   HTML ids and anchors in non-markdown targets are not recognised or verified.
// - Only inline links/images and `[id]: url` definitions are read; shortcut references (`[text]`)
//   and links inside raw HTML blocks are ignored.
// - Fenced blocks (three or more backticks or tildes) and single-line inline code are skipped for
//   links; indented code blocks and multi-line code spans are not.
// - Only the files listed above are scanned; code comments and other file types are not.
// - It does not know about identity or privacy rules beyond home-directory paths: who may appear in
//   the repository is enforced by review, not by this script.
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, relative, resolve, sep } from 'node:path'

const root = join(import.meta.dirname, '..')

/** Patterns for absolute home-directory paths (`/Users/<name>/`, `/home/<name>/`). */
export const FORBIDDEN_PATTERNS = [/\/Users\/[A-Za-z0-9._-]+\//, /\/home\/[A-Za-z0-9._-]+\//]

/** Removes fenced code blocks and inline code spans, so example links and paths are not checked. */
export function stripCode(markdown) {
  return stripFences(markdown).replace(/`[^`\n]*`/g, '')
}

/** URL targets of inline links/images (`[t](url)`) and reference definitions (`[id]: url`). */
export function extractLinkTargets(markdown) {
  const text = stripCode(markdown)
  const targets = []
  for (const match of text.matchAll(/\]\(\s*<?([^)\s>]+)>?(?:\s+(?:"[^"]*"|'[^']*'))?\s*\)/g)) {
    targets.push(match[1])
  }
  for (const match of text.matchAll(/^\s{0,3}\[[^\]]+\]:\s*<?(\S+?)>?(?:\s+.*)?$/gm)) {
    targets.push(match[1])
  }
  return targets
}

/** GitHub-style heading slug: lower case, punctuation dropped, spaces to hyphens. */
export function slugify(heading) {
  return heading
    .trim()
    .toLowerCase()
    .replace(/`/g, '')
    .replace(/[^\p{L}\p{N}\s_-]/gu, '')
    .replace(/\s/g, '-')
}

export function headingSlugs(markdown) {
  const slugs = new Set()
  const seen = new Map()
  for (const match of stripFences(markdown).matchAll(/^#{1,6}\s+(.+?)\s*#*\s*$/gm)) {
    const base = slugify(match[1].replace(/\[([^\]]*)\]\([^)]*\)/g, '$1'))
    const count = seen.get(base) ?? 0
    seen.set(base, count + 1)
    slugs.add(count === 0 ? base : `${base}-${count}`)
  }
  return slugs
}

/** Removes fenced blocks; a fence of 4+ backticks or tildes only closes on the same fence. */
export function stripFences(markdown) {
  return markdown.replace(/^(`{3,}|~{3,})[^\n]*\n[\s\S]*?^\1[^\n]*$/gm, '')
}

export function* markdownFiles(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const path = join(dir, entry.name)
    if (entry.isDirectory()) yield* markdownFiles(path)
    else if (entry.name.endsWith('.md')) yield path
  }
}

/** Link problems for one file. `read` and `exists` are injectable for tests. */
export function checkLinks(file, markdown, { exists = existsSync, read = readFileSync } = {}) {
  const problems = []
  const own = headingSlugs(markdown)
  for (const target of extractLinkTargets(markdown)) {
    if (/^[a-z][a-z0-9+.-]*:/i.test(target) || target.startsWith('//')) continue // external
    const [pathPart, anchor] = target.split('#')
    let decoded
    try {
      decoded = decodeURIComponent(pathPart ?? '')
    } catch {
      problems.push(`${file}: bad link encoding: ${target}`)
      continue
    }
    if (decoded === '') {
      if (anchor && !own.has(anchor.toLowerCase()))
        problems.push(`${file}: no heading for #${anchor}`)
      continue
    }
    const resolved = resolve(dirname(file), decoded.split('?')[0])
    if (!exists(resolved)) {
      problems.push(`${file}: broken link: ${target}`)
      continue
    }
    if (anchor && resolved.endsWith('.md')) {
      const slugs = headingSlugs(read(resolved, 'utf8'))
      if (!slugs.has(anchor.toLowerCase())) {
        problems.push(`${file}: no heading for #${anchor} in ${decoded}`)
      }
    }
  }
  return problems
}

/** Script names from the first column of README table rows such as "| `npm run lint` | ... |". */
export function readmeScriptNames(readme) {
  const names = new Set()
  // Only the "npm scripts" section counts; other tables may show npm commands that are not scripts.
  const match = /^## npm scripts\s*$([\s\S]*?)(?=^## |(?![\s\S]))/m.exec(readme)
  const section = match ? match[1] : readme
  for (const line of section.split('\n')) {
    const cell = /^\|\s*`npm (?:run )?([\w:.-]+)(?:\s[^`]*)?`\s*\|/.exec(line)
    if (cell) names.add(cell[1])
  }
  return names
}

export function compareScripts(documented, actual) {
  const problems = []
  for (const name of documented) {
    if (!actual.has(name))
      problems.push(`README lists "npm run ${name}", which is not in package.json`)
  }
  for (const name of actual) {
    if (!documented.has(name)) {
      problems.push(`package.json script "${name}" is missing from the README scripts table`)
    }
  }
  return problems
}

export function findForbidden(file, text) {
  const problems = []
  for (const pattern of FORBIDDEN_PATTERNS) {
    if (pattern.test(text)) problems.push(`${file}: contains an absolute home-directory path`)
  }
  return problems
}

/** README.md, supabase/README.md, the PR template and every markdown file under docs/. */
export function scannedFiles() {
  return [
    join(root, 'README.md'),
    join(root, 'supabase', 'README.md'),
    join(root, '.github', 'pull_request_template.md'),
    ...markdownFiles(join(root, 'docs')),
  ].filter((file) => existsSync(file))
}

function main() {
  const files = scannedFiles()
  const problems = []
  for (const file of files) {
    const text = readFileSync(file, 'utf8')
    const rel = relative(root, file).split(sep).join('/')
    problems.push(...checkLinks(file, text).map((p) => p.replace(file, rel)))
    problems.push(...findForbidden(rel, text))
  }

  const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))
  problems.push(
    ...compareScripts(
      readmeScriptNames(readFileSync(join(root, 'README.md'), 'utf8')),
      new Set(Object.keys(pkg.scripts ?? {})),
    ),
  )

  if (problems.length > 0) {
    console.error(`docs:check failed:\n${problems.map((p) => `  - ${p}`).join('\n')}`)
    process.exit(1)
  }
  console.log(`docs:check ok (${files.length} files)`)
}

if (import.meta.filename === process.argv[1]) main()
