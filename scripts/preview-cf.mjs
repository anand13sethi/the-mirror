// Serves dist/ with the LOCAL Cloudflare Workers emulator (`wrangler dev`, assets-only Worker
// configured by wrangler.jsonc). Run via `npm run preview:cf`, which builds first.
// Nothing here logs in, deploys, or needs a Cloudflare account.
//
// Isolation: everything wrangler would normally write under the user's home, cache or temp
// folders (global config, metrics opt-in state, logs, dev registry, caches, update-check cache,
// miniflare temp files) is redirected into the gitignored `.wrangler/` folder, and telemetry,
// error reports and the npm update check are switched off. This covers macOS and Linux; on
// Windows USERPROFILE, TEMP and TMP would need redirecting as well.
import { spawn } from 'node:child_process'
import { mkdirSync } from 'node:fs'
import { join } from 'node:path'

const root = join(import.meta.dirname, '..')
const state = join(root, '.wrangler')
const dirs = ['home', 'xdg-config', 'xdg-cache', 'tmp', 'cache', 'logs', 'registry', 'state']
for (const dir of dirs) mkdirSync(join(state, dir), { recursive: true })

const env = {
  ...process.env,
  // Wrangler resolves its global dirs from HOME / XDG_*; point them inside the project.
  HOME: join(state, 'home'),
  XDG_CONFIG_HOME: join(state, 'xdg-config'),
  XDG_CACHE_HOME: join(state, 'xdg-cache'),
  TMPDIR: join(state, 'tmp'),
  WRANGLER_CACHE_DIR: join(state, 'cache'),
  MINIFLARE_CACHE_DIR: join(state, 'cache'),
  WRANGLER_LOG_PATH: join(state, 'logs'),
  WRANGLER_REGISTRY_PATH: join(state, 'registry'),
  // No telemetry, error reports, prompts or Cloudflare network lookups.
  WRANGLER_SEND_METRICS: 'false',
  WRANGLER_SEND_ERROR_REPORTS: 'false',
  WRANGLER_NO_SKILLS_UPDATE_PROMPTS: 'true',
  DO_NOT_TRACK: '1',
  CLOUDFLARE_CF_FETCH_ENABLED: 'false',
  // Hiding the banner also skips its update check (a request to registry.npmjs.org).
  WRANGLER_HIDE_BANNER: 'true',
}

const wrangler = join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js')
const args = [
  wrangler,
  'dev',
  '--local',
  '--ip',
  '127.0.0.1',
  '--port',
  '8787',
  '--persist-to',
  join(state, 'state'),
]
const child = spawn(process.execPath, args, { cwd: root, env, stdio: 'inherit' })

for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP']) {
  process.on(signal, () => child.kill(signal))
}
child.on('exit', (code, signal) => process.exit(code ?? (signal ? 1 : 0)))
