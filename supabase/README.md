# supabase/

CLI configuration (`config.jsonc`) and database migrations (`migrations/`, empty for now) for The Mirror. There is no local Supabase stack; the app uses a hosted project.

Run the CLI only through the project wrapper:

```sh
npm run supabase -- <args>
```

Never run a bare `supabase`: it writes a cache to `~/.supabase`. The wrapper keeps its state in the git-ignored `.cache/supabase-home` and turns off telemetry.

Setup, environment variables and `npm run db:types`: [docs/environment-setup.md](../docs/environment-setup.md). Keep secrets out of this folder; `config.jsonc` only holds `env(...)` references.
