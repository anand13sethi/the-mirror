import fs from 'node:fs'
import path from 'node:path'
import js from '@eslint/js'
import prettier from 'eslint-config-prettier'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import { defineConfig, globalIgnores } from 'eslint/config'
import globals from 'globals'
import tseslint from 'typescript-eslint'

const SUPABASE_LAYERING_MESSAGE =
  'Do not use Supabase from here. Call a feature service (src/features/<name>/services) through a hook instead.'

const SUPABASE_PATTERN = {
  group: [
    '@supabase/*',
    '@/lib/supabase',
    '@/lib/supabase/*',
    '**/lib/supabase',
    '**/lib/supabase/*',
  ],
  message: SUPABASE_LAYERING_MESSAGE,
}
const SUPABASE_IMPORT_SELECTOR = {
  selector: 'ImportExpression[source.value=/^@supabase\\/|lib\\/supabase/]',
  message: SUPABASE_LAYERING_MESSAGE,
}

const FEATURES_DIR = path.join(import.meta.dirname, 'src/features')
const FEATURE_NAMES = fs
  .readdirSync(FEATURES_DIR, { withFileTypes: true })
  .filter((entry) => entry.isDirectory())
  .map((entry) => entry.name)

// Feature files nested deeper than this are not covered by the relative cross-feature check.
const MAX_FEATURE_DEPTH = 4

const featureMessage = (own) =>
  `Import a feature through its public entry (@/features/<name> or @/features/<name>/forms), not its internals.${
    own ? ' Files inside a feature may import their own internals.' : ''
  }`

// Everything under a feature except the public entries, optionally excluding the importer's own.
//
// `depth` is how many folders deep the importing file sits inside its own feature
// (src/features/<own>/a.ts is 0, .../components/a.ts is 1). It lets us also catch relative
// imports that climb out of the feature into another one, e.g. `../../groups/services` from
// `components/`: depth + 1 `../` lands in src/features/.
function featurePattern(own, depth) {
  const up = '../'.repeat((depth ?? 0) + 1)
  const others = own && depth !== undefined ? FEATURE_NAMES.filter((name) => name !== own) : []
  return {
    group: [
      ...others.flatMap((other) => [`${up}${other}/**`, `!${up}${other}/forms`]),
      '@/features/*/**',
      '**/features/*/**',
      '!@/features/*/forms',
      '!**/features/*/forms',
      ...(own ? [`!@/features/${own}/**`, `!**/features/${own}/**`] : []),
    ],
    message: featureMessage(own),
  }
}
function featureImportSelector(own) {
  const other = own ? `(?!${own}\\x2f)` : ''
  const tail = `features\\x2f${other}[^\\x2f]+\\x2f(?!forms$)`
  return {
    // Alias form (`@/features/x/...`) and relative form (`../features/x/...`).
    selector: `ImportExpression[source.value=/^@\\x2f${tail}|^\\..*\\x2f${tail}/]`,
    message: featureMessage(own),
  }
}

function restrict(patterns, selectors) {
  return {
    'no-restricted-imports': ['error', { patterns }],
    'no-restricted-syntax': ['error', ...selectors],
  }
}

const TESTS = '**/*.test.{ts,tsx}'

function layeringConfigs() {
  return [
    {
      // App code outside features: no Supabase, no feature internals.
      files: ['src/**/*.{ts,tsx}'],
      ignores: ['src/features/**', 'src/lib/**', 'src/test/**', TESTS],
      rules: restrict(
        [SUPABASE_PATTERN, featurePattern()],
        [SUPABASE_IMPORT_SELECTOR, featureImportSelector()],
      ),
    },
    {
      // Library code, test helpers and tests outside features may use Supabase, but still go
      // through feature public entries.
      files: ['src/lib/**/*.{ts,tsx}', 'src/test/**/*.{ts,tsx}', `src/${TESTS}`],
      ignores: ['src/features/**'],
      rules: restrict([featurePattern()], [featureImportSelector()]),
    },
    ...FEATURE_NAMES.flatMap((name) => [
      {
        // Catch-all for any depth: no Supabase; other features by public entry only. The
        // depth-specific blocks below add the relative cross-feature check and take precedence.
        files: [`src/features/${name}/**/*.{ts,tsx}`],
        ignores: [`src/features/${name}/services/**`, `src/features/${name}/**/*.test.{ts,tsx}`],
        rules: restrict(
          [SUPABASE_PATTERN, featurePattern(name)],
          [SUPABASE_IMPORT_SELECTOR, featureImportSelector(name)],
        ),
      },
      {
        files: [
          `src/features/${name}/services/**/*.{ts,tsx}`,
          `src/features/${name}/**/*.test.{ts,tsx}`,
        ],
        rules: restrict([featurePattern(name)], [featureImportSelector(name)]),
      },
    ]),
    ...FEATURE_NAMES.flatMap((name) =>
      Array.from({ length: MAX_FEATURE_DEPTH + 1 }, (_, depth) => depth).flatMap((depth) => {
        const here = `src/features/${name}/${'*/'.repeat(depth)}*`
        return [
          {
            // Inside a feature (outside its services): no Supabase; other features by public
            // entry only.
            files: [`${here}.{ts,tsx}`],
            ignores: [
              `src/features/${name}/services/**`,
              `src/features/${name}/**/*.test.{ts,tsx}`,
            ],
            rules: restrict(
              [SUPABASE_PATTERN, featurePattern(name, depth)],
              [SUPABASE_IMPORT_SELECTOR, featureImportSelector(name)],
            ),
          },
          {
            // Services and tests inside a feature may use Supabase.
            files: [
              ...(depth >= 1
                ? [`src/features/${name}/services/${'*/'.repeat(depth - 1)}*.{ts,tsx}`]
                : []),
              `${here}.test.{ts,tsx}`,
            ],
            rules: restrict([featurePattern(name, depth)], [featureImportSelector(name)]),
          },
        ]
      }),
    ),
  ]
}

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
    // Generated by `npm run db:types`. With no composite types, the generator's helper types contain
    // `keyof {}` (which is `never`) in a union, which this rule flags.
    files: ['src/lib/supabase/database.types.ts'],
    rules: { '@typescript-eslint/no-redundant-type-constituents': 'off' },
  },
  {
    // shadcn-style UI files export `xVariants` helpers next to their components. Fast refresh then
    // does a full reload when such a file changes, which is acceptable for these small leaf files.
    files: ['src/components/ui/**/*.tsx'],
    rules: { 'react-refresh/only-export-components': 'off' },
  },
  // Layering rules. Two boundaries, both allow-list style so new folders are covered by default:
  //
  // 1. The Supabase client is reachable only from feature services (src/features/*/services/**)
  //    and src/lib/**; tests may import it to mock or assert on it.
  // 2. A feature is used through its public entries only: `@/features/<name>` and
  //    `@/features/<name>/forms`. Code outside the feature (and other features) must not reach
  //    into its services, components, hooks or types. A feature's own files import each other
  //    freely (relative imports never match these patterns).
  //
  // Static imports and re-exports are caught by no-restricted-imports; dynamic import() by the
  // ImportExpression selectors. `require()` is not covered (the codebase is ESM only).
  // ESLint replaces (does not merge) a rule's options per file, so the file sets below are
  // disjoint and each lists every restriction that applies to it.
  ...layeringConfigs(),
  {
    // Config files and build/CI scripts run in Node
    files: ['*.config.{js,ts}', 'scripts/**/*.mjs', 'supabase/**/*.mjs'],
    languageOptions: {
      globals: globals.node,
    },
  },
  prettier,
])
