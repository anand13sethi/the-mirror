import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const SUPABASE_LAYERING_MESSAGE =
  'Do not use Supabase from here. Call a feature service (src/features/<name>/services) through a hook instead.'

export default defineConfig([
  globalIgnores([
    'dist',
    'coverage',
    '.local',
    '.wrangler',
    '.screenshots',
    '.cache',
    'node_modules',
  ]),
  {
    files: ['**/*.{js,mjs,ts,tsx}'],
    extends: [js.configs.recommended, tseslint.configs.recommended],
  },
  {
    // Type-aware rules for application code
    files: ['src/**/*.{ts,tsx}'],
    extends: [
      tseslint.configs.recommendedTypeChecked,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      globals: globals.browser,
      parserOptions: {
        projectService: true,
        tsconfigRootDir: import.meta.dirname,
      },
    },
  },
  {
    // shadcn-style UI files export `xVariants` helpers next to their components. Fast refresh then
    // does a full reload when such a file changes, which is acceptable for these small leaf files.
    files: ['src/components/ui/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  {
    // Layering rule: the Supabase client is reachable only from feature services
    // (src/features/*/services/**) and src/lib/**; tests may import it to mock or assert on it.
    // Everything else under src/ (routes, components, app, config, hooks, feature components and
    // hooks...) goes through a service. Allow-list by exception, so new folders are covered.
    // Static imports and re-exports are caught by no-restricted-imports; dynamic import() by the
    // ImportExpression selector below. `require()` is not covered (the codebase is ESM only).
    files: ['src/**/*.{ts,tsx}'],
    ignores: ['src/features/*/services/**', 'src/lib/**', '**/*.test.{ts,tsx}', 'src/test/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: [
                '@supabase/*',
                '@/lib/supabase',
                '@/lib/supabase/*',
                '**/lib/supabase',
                '**/lib/supabase/*',
              ],
              message: SUPABASE_LAYERING_MESSAGE,
            },
          ],
        },
      ],
      'no-restricted-syntax': [
        'error',
        {
          selector: 'ImportExpression[source.value=/^@supabase\\/|lib\\/supabase/]',
          message: SUPABASE_LAYERING_MESSAGE,
        },
      ],
    },
  },
  {
    // Config files and build/CI scripts run in Node
    files: ['*.config.{js,ts}', 'scripts/**/*.mjs'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
])
