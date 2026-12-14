// Regenerates src/lib/supabase/database.types.ts from the hosted database (`npm run db:types`).
//
// Needs, from the environment (never from a file in this repo):
//   SUPABASE_PROJECT_ID    the project reference (Project Settings -> General -> Reference ID)
//   SUPABASE_ACCESS_TOKEN  a personal access token from https://supabase.com/dashboard/account/tokens
//
// The existing file is only replaced when the CLI succeeds and its output looks like generated
// types, so a failed run (no network, bad token) never truncates or corrupts it. The output is
// formatted with the project's Prettier config so `format:check` stays green.
import { spawnSync } from 'node:child_process'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { cliBinary, cliEnv, root } from './supabase.mjs'

const target = join(root, 'src', 'lib', 'supabase', 'database.types.ts')
const prettierBinary = join(root, 'node_modules', '.bin', 'prettier')

// Project refs are short lowercase alphanumeric ids; anything else is a typo or a pasted URL.
const PROJECT_ID_PATTERN = /^[a-z0-9]{8,40}$/

/** Checks the required environment variables. Returns a friendly error or the project id. */
export function validateEnv(env) {
  const projectId = (env.SUPABASE_PROJECT_ID ?? '').trim()
  const token = (env.SUPABASE_ACCESS_TOKEN ?? '').trim()
  const problems = []
  if (!projectId) problems.push('SUPABASE_PROJECT_ID is not set (the project reference id).')
  else if (!PROJECT_ID_PATTERN.test(projectId))
    problems.push('SUPABASE_PROJECT_ID should be the short project reference, not a URL or name.')
  if (!token) problems.push('SUPABASE_ACCESS_TOKEN is not set (a personal access token).')
  return problems.length > 0 ? { ok: false, problems } : { ok: true, projectId }
}

/** Arguments for the CLI. The project id is validated first and passed as one argument, no shell. */
export function buildCliArgs(projectId) {
  return [
    'gen',
    'types',
    'typescript',
    `--remote=${projectId}`,
    '--schema',
    'public',
    // The CLI switches to JSON output when it detects an AI-agent environment (for example
    // CURSOR_AGENT), which would break both the types on stdout and the error text.
    '--agent=no',
  ]
}

/** Sanity check so an error message or empty output is never written over the types file. */
export function looksLikeGeneratedTypes(output) {
  return /export type Database\b/.test(output)
}

function fail(lines) {
  console.error(lines.join('\n'))
  process.exit(1)
}

function main() {
  const checked = validateEnv(process.env)
  if (!checked.ok) {
    fail([
      'Cannot generate database types:',
      ...checked.problems.map((problem) => `  - ${problem}`),
      '',
      'Example:',
      '  SUPABASE_PROJECT_ID=<ref> SUPABASE_ACCESS_TOKEN=<token> npm run db:types',
      'See docs/environment-setup.md. Nothing was changed.',
    ])
  }

  const generated = spawnSync(cliBinary, buildCliArgs(checked.projectId), {
    cwd: root,
    env: cliEnv(),
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  })
  if (generated.error || generated.status !== 0 || !looksLikeGeneratedTypes(generated.stdout)) {
    fail([
      'The Supabase CLI did not produce types. src/lib/supabase/database.types.ts was left as it was.',
      generated.error ? String(generated.error.message) : (generated.stderr ?? '').trim(),
    ])
  }

  const formatted = spawnSync(prettierBinary, ['--stdin-filepath', target], {
    cwd: root,
    input: generated.stdout,
    encoding: 'utf8',
  })
  if (formatted.status !== 0 || !looksLikeGeneratedTypes(formatted.stdout)) {
    fail(['Formatting the generated types failed. Nothing was changed.', formatted.stderr ?? ''])
  }

  // Write next to the target, then rename: replacing a file in the same folder is atomic.
  const temporary = `${target}.${process.pid}.tmp`
  try {
    writeFileSync(temporary, formatted.stdout)
    renameSync(temporary, target)
  } catch (error) {
    rmSync(temporary, { force: true })
    fail([`Could not write the types file: ${error.message}`])
  }
  console.log('Updated src/lib/supabase/database.types.ts')
}

if (import.meta.filename === process.argv[1]) main()
