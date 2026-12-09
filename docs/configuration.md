# Configuration

All tunable values live in one file: `src/config/app.config.ts`.

- **Defaults** are in the `defaults` object, and each value has a comment explaining it.
- **Validation:** the app refuses to start if a value breaks a rule (for example, a duration that is off the time grid, or `members.min > members.max`).
- **Environment overrides:** the variables listed in `ENV_OVERRIDES` replace a default when they are set, e.g. `STUDENTAL_DEFAULT_DURATION_MIN=90`. Put them in `.env.local` for local work (never committed) or in Vercel's project settings.
- **Use in code:** `import { appConfig } from "@/config/app.config"`. Never write these numbers as literals anywhere else.
- **Tests** must derive their inputs from `defaults`, so changing a default never breaks a test.

Database-side limits (member limit, grid, retention) will be mirrored from this file into the `app_settings` table by `npm run config:sync-db` (coming later in Milestone 1).
