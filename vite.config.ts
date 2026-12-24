import { fileURLToPath, URL } from 'node:url'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { defineConfig, type Plugin } from 'vitest/config'
import { assertNoSecretsInEnv } from './src/config/env-validation.ts'
import { NAVIGATION_FALLBACK_DENYLIST } from './src/config/pwa-navigation.ts'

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

// Installable PWA with an offline app shell. See docs/pwa.md for the strategy and its limits.
// The service worker precaches the built app and answers navigations with the precached shell. It
// has NO runtime caching on purpose: API, auth and storage traffic (*.supabase.co) and `?code=`
// auth callbacks always go to the network.
function pwa(): Plugin[] {
  return VitePWA({
    // The user decides when to update (a toast with a Reload button), so the new worker waits and
    // `skipWaiting` / `clientsClaim` stay off.
    registerType: 'prompt',
    strategies: 'generateSW',
    // We register ourselves through `virtual:pwa-register` (src/app/pwa), in production only and
    // after the window `load` event, so the worker's install and the offline precache (the
    // `workbox` block below) start once the first screen is up.
    injectRegister: false,
    devOptions: { enabled: false },
    // The icon PNGs are precached by the glob patterns below; don't list them twice.
    includeManifestIcons: false,
    manifest: {
      id: '/',
      name: 'The Mirror',
      short_name: 'The Mirror',
      description: 'Better, together. Unfortunately.',
      start_url: '/home',
      scope: '/',
      display: 'standalone',
      theme_color: '#f7f7f2',
      background_color: '#f7f7f2',
      lang: 'en',
      categories: ['lifestyle', 'health'],
      icons: [
        { src: 'pwa-192x192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
        { src: 'pwa-512x512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
        {
          src: 'maskable-icon-512x512.png',
          sizes: '512x512',
          type: 'image/png',
          purpose: 'maskable',
        },
      ],
    },
    workbox: {
      // The app shell and every lazy route chunk, so any route works offline. Fonts: only the
      // Latin and Latin Extended Inter subsets are precached (the other scripts load from the
      // network when a page actually needs them; see docs/pwa.md).
      globPatterns: [
        '**/*.{js,css,html,svg,png,ico}',
        'assets/inter-latin-wght-normal-*.woff2',
        'assets/inter-latin-ext-wght-normal-*.woff2',
        'assets/newsreader-latin-wght-normal-*.woff2',
        'assets/newsreader-latin-ext-wght-normal-*.woff2',
      ],
      // Generator source art: not referenced by the manifest or index.html, so offline never needs it.
      // push-sw.js is loaded by importScripts below, not precached as part of the app shell.
      globIgnores: ['**/pwa-icon.svg', 'push-sw.js'],
      // Phone notifications: the push and notificationclick handlers (public/push-sw.js). See
      // docs/features/notifications.md, "Phone notifications".
      importScripts: ['push-sw.js'],
      navigateFallback: '/index.html',
      // Navigations that must reach the network instead of getting the HTML shell (missing hashed
      // assets and static files); see src/config/pwa-navigation.ts.
      navigateFallbackDenylist: NAVIGATION_FALLBACK_DENYLIST,
      cleanupOutdatedCaches: true,
      // No runtime caching of any kind.
      runtimeCaching: [],
      skipWaiting: false,
      clientsClaim: false,
    },
  })
}

// https://vite.dev/config/
export default defineConfig({
  plugins: [rejectSecretEnv(), react(), tailwindcss(), pwa()],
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
