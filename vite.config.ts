import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig, type Plugin } from 'vitest/config'
import { assertNoSecretsInEnv } from './src/config/env-validation.ts'

// Fails `vite build`, `vite dev` and vitest when a VITE_* value looks like a secret key. Vite has
// already merged .env files and process.env (which is where Cloudflare Workers Builds puts build
// variables) into `config.env`. VITE_* values are inlined into the public bundle, so catching a
// pasted secret here keeps it from ever being built or deployed. The error never shows the value.
function rejectSecretEnv(): Plugin {
  return {
    name: 'reject-secret-env',
    configResolved(config) {
      assertNoSecretsInEnv(config.env)
    },
  }
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [rejectSecretEnv(), react(), tailwindcss()],
  resolve: {
    alias: {
      '@': fileURLToPath(new URL('./src', import.meta.url)),
    },
  },
  build: {
    rolldownOptions: {
      output: {
        // supabase-js (and its @supabase/* parts) is the largest dependency and changes rarely, so
        // it gets its own long-cacheable chunk instead of inflating the app entry chunk.
        codeSplitting: {
          groups: [{ name: 'vendor-supabase', test: /node_modules[\\/]@supabase[\\/]/ }],
        },
      },
    },
  },
  test: {
    environment: 'jsdom',
    globals: false,
    setupFiles: ['./src/test/setup.ts'],
    css: false,
    // Tests run as "unconfigured" even if a developer has a real .env.local. Tests that need a
    // configured environment stub these (vi.stubEnv) or pass values to parseEnv directly.
    env: { VITE_SUPABASE_URL: '', VITE_SUPABASE_PUBLISHABLE_KEY: '' },
  },
})
