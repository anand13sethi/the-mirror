import { describe, expect, it } from 'vitest'
import {
  checkLinks,
  compareScripts,
  extractLinkTargets,
  findForbidden,
  headingSlugs,
  readmeScriptNames,
  scannedFiles,
  slugify,
  stripFences,
} from './check-docs.mjs'

describe('extractLinkTargets', () => {
  it('finds inline and reference links, and ignores code', () => {
    const md = [
      'See [a](docs/a.md#top) and ![img](pic.png "title").',
      '`[not](a-link.md)` and',
      '```',
      '[also not](nope.md)',
      '```',
      '[ref]: other.md',
    ].join('\n')
    expect(extractLinkTargets(md)).toEqual(['docs/a.md#top', 'pic.png', 'other.md'])
  })
})

describe('headings', () => {
  it('slugifies like GitHub and numbers duplicates', () => {
    expect(slugify('5. Environment variables')).toBe('5-environment-variables')
    expect(slugify('Why `Workers` & not Pages?')).toBe('why-workers--not-pages')
    expect([...headingSlugs('# A\n## A\n```\n# hidden\n```\n')]).toEqual(['a', 'a-1'])
  })
})

describe('checkLinks', () => {
  const exists = (path) => path.endsWith('/docs/real.md')
  const read = () => '# Real heading\n'
  const file = '/repo/docs/page.md'

  it('accepts existing files and matching anchors, and skips external links', () => {
    const md = '[x](real.md#real-heading) [y](https://example.com/nope) [z](#own)\n\n# Own\n'
    expect(checkLinks(file, md, { exists, read })).toEqual([])
  })

  it('reports missing files and anchors', () => {
    const md = '[x](missing.md) [y](real.md#nope) [z](#nowhere)'
    expect(checkLinks(file, md, { exists, read })).toHaveLength(3)
  })
})

describe('scripts table', () => {
  it('reads script names from the first column only', () => {
    const readme = [
      '| Script | Description |',
      '| --- | --- |',
      '| `npm run lint` | Runs `npm run format` too |',
      '| `npm test` | tests |',
      '| `npm run supabase -- <args>` | cli |',
    ].join('\n')
    expect([...readmeScriptNames(readme)]).toEqual(['lint', 'test', 'supabase'])
  })

  it('ignores npm commands outside the "npm scripts" section', () => {
    const readme = [
      '## Install',
      '| `npm ci` | install |',
      '## npm scripts',
      '| `npm run lint` | lint |',
      '## Contributing',
      '| `npm run other` | not a script row |',
    ].join('\n')
    expect([...readmeScriptNames(readme)]).toEqual(['lint'])
  })

  it('reports differences in both directions', () => {
    expect(compareScripts(new Set(['a', 'b']), new Set(['b', 'c']))).toHaveLength(2)
    expect(compareScripts(new Set(['a']), new Set(['a']))).toEqual([])
  })
})

describe('findForbidden', () => {
  it('flags absolute home paths, not neutral text', () => {
    expect(findForbidden('f.md', 'cd /Users/someone/project')).toHaveLength(1)
    expect(findForbidden('f.md', 'see /home/someone/project/file')).toHaveLength(1)
    expect(findForbidden('f.md', 'jane.doe@example.com in ~/project and /usr/local/bin')).toEqual(
      [],
    )
  })
})

describe('stripFences', () => {
  it('removes backtick and tilde fences', () => {
    const md = ['a', '```', '[x](x.md)', '```', '~~~', '[y](y.md)', '~~~', 'b'].join('\n')
    expect(stripFences(md)).not.toMatch(/x\.md|y\.md/)
  })

  it('treats a four-backtick fence as one block, even with three backticks inside', () => {
    const fence = '`'.repeat(4)
    const inner = '`'.repeat(3)
    const md = ['a', fence + 'md', inner, '[x](x.md)', inner, fence, '[after](after.md)'].join('\n')
    const out = stripFences(md)
    expect(out).not.toMatch(/x\.md/)
    expect(out).toMatch(/after\.md/)
  })
})

describe('scannedFiles', () => {
  it('includes the README, the supabase README and the PR template', () => {
    expect(scannedFiles().some((f) => /[\\/]README\.md$/.test(f))).toBe(true)
    expect(scannedFiles().some((f) => /supabase[\\/]README\.md$/.test(f))).toBe(true)
    expect(scannedFiles().some((f) => /pull_request_template\.md$/.test(f))).toBe(true)
    expect(scannedFiles().some((f) => /docs[\\/]architecture\.md$/.test(f))).toBe(true)
  })
})
