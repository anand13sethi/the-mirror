# supabase/

CLI configuration (`config.jsonc`), database migrations (`migrations/`, the core schema) and their tests (`tests/`) for The Mirror. There is no local Supabase stack; the app uses a hosted project. The schema, who can read and write what, and how to apply it: [docs/database.md](../docs/database.md).

Run the CLI only through the project wrapper:

```sh
npm run supabase -- <args>
```

Never run a bare `supabase`: it writes a cache to `~/.supabase`. The wrapper keeps its state in the git-ignored `.cache/supabase-home` and turns off telemetry.

Setup, environment variables and `npm run db:types`: [docs/environment-setup.md](../docs/environment-setup.md). Keep secrets out of this folder; `config.jsonc` only holds `env(...)` references.

Migrations are applied by the owner (`npm run supabase -- db push --remote`, or the SQL editor; without `--remote` the CLI targets a local Docker stack, which this project does not use); nothing here is ever pushed automatically. The row level security tests in `tests/` run PGlite with a small Supabase stand-in (`supabase-shim.sql`) and need no Docker: `npx vitest run supabase/tests`.
