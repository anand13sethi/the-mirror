import { parseEnv, type EnvResult } from '@/config/env-validation'

/**
 * The validated environment this build was made with. The rules live in `env-validation.ts` so
 * the build (vite.config.ts) can share them. A build with a secret in a `VITE_*` variable never
 * gets this far: it fails in the build step.
 */
export const env: EnvResult = parseEnv(import.meta.env)

export const isSupabaseConfigured: boolean = env.configured
