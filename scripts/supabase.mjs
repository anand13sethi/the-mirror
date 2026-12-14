// Runs the project-local Supabase CLI with its state kept inside the project.
// Use via `npm run supabase -- <args>` (for example `npm run supabase -- --version`).
//
// Why: left alone, the CLI writes a version-check cache to `~/.supabase`, stores logins in the OS
// keyring and sends telemetry. `SUPABASE_HOME` moves the CLI's home folder into the gitignored
// `.cache/supabase-home`; the other variables switch the update notifier, keyring and telemetry
// off. HOME itself is not redirected, so everything else behaves normally.
// This script never logs in. Commands that talk to a hosted project read SUPABASE_ACCESS_TOKEN
// from the environment.
import { spawn } from 'node:child_process'
import { existsSync, mkdirSync } from 'node:fs'
import { join } from 'node:path'

export const root = join(import.meta.dirname, '..')
export const cliBinary = join(root, 'node_modules', '.bin', 'supabase')
const cliHome = join(root, '.cache', 'supabase-home')

export function cliEnv(base = process.env) {
  return {
    ...base,
    SUPABASE_HOME: cliHome,
    SUPABASE_NO_UPDATE_NOTIFIER: '1',
    SUPABASE_NO_KEYRING: '1',
    SUPABASE_TELEMETRY_DISABLED: '1',
    DO_NOT_TRACK: '1',
  }
}

export function runCli(args, options = {}) {
  if (!existsSync(cliBinary)) {
    console.error('The Supabase CLI is not installed. Run `npm ci` first.')
    process.exit(1)
  }
  mkdirSync(cliHome, { recursive: true })
  return spawn(cliBinary, args, { cwd: root, env: cliEnv(), ...options })
}

// Only run when executed directly (db-types.mjs imports the helpers above).
if (import.meta.filename === process.argv[1]) {
  const child = runCli(process.argv.slice(2), { stdio: 'inherit' })
  child.on('error', (error) => {
    console.error(`Could not start the Supabase CLI: ${error.message}`)
    process.exit(1)
  })
  child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
}
