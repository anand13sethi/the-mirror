/// <reference types="vite/client" />
/// <reference types="vite-plugin-pwa/client" />

// Public, build-time variables only: Vite inlines every `VITE_*` value into the bundle, so
// nothing secret may ever be added here. Both are optional; `src/config/env.ts` validates them.
interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
