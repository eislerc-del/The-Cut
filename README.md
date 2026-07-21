# The Cut

Personal weight-cut tracker: a phased cutting plan with daily weigh-ins, a 7-day trend average ("the truth"), execution stats (protein / steps / lifts), a lift progression log (top set per exercise, deltas and PRs), and bail signals that tell you when eating more *is* the plan.

Originally a single-file Claude artifact (preserved as `cut-tracker.tsx.orig`), now a proper Vite + React + TypeScript app backed by Supabase.

## Data & sync

Data syncs to Supabase (schema in `supabase/schema.sql`, one row per day/setting/bail-week, RLS-scoped per user). Without the `VITE_SUPABASE_*` env vars the app runs entirely on `localStorage` (key `cut-tracker-v1`); with them set it requires a sign-in. localStorage doubles as a local mirror, and on first sign-in against an empty database any existing local data is uploaded automatically.

### Setup

1. Run `supabase/schema.sql` in your Supabase project's SQL editor (already done if the tables exist).
2. Copy `.env.example` to `.env` and fill in the project URL + publishable key (Project Settings → API Keys).
3. Email/password auth is used. Create your account from the sign-in screen; if "Confirm email" is enabled in Supabase Auth settings (the default), click the confirmation link before signing in — or disable it for a solo project.

## Lift progression

The LIFTS card (under the daily log) records your top set per exercise per day — name, weight, optional reps. Exercise names match case- and whitespace-insensitively ("bench  press" logs to "Bench Press"). Each exercise shows its latest set, the weight delta vs the previous session, and a ★ when the latest set ties or beats your best. Logging a lift automatically marks that day as lifted. Works in local mode; with Supabase, run the "Exercise lift log" section at the bottom of `supabase/schema.sql` once (SQL Editor) to sync it.

## WHOOP integration

With WHOOP connected, the app shows a daily card (recovery, sleep, strain, calories burned) and an estimated calorie deficit next to what you logged. Strength-type WHOOP workouts also mark the day as lifted in the synced data. Everything flows through the `whoop` Edge Function — the WHOOP client secret and tokens never reach the browser (tokens live in `whoop_connections`, which has no client access at all).

### Setup (requires the Supabase backend)

1. **Apply the schema** — run the "WHOOP integration" section at the bottom of `supabase/schema.sql` in the Supabase SQL editor (rerunning just that section is safe; it's independent of the tables above it).
2. **Create a WHOOP developer app** at <https://developer-dashboard.whoop.com>:
   - Scopes: `offline`, `read:recovery`, `read:cycles`, `read:sleep`, `read:workout`
   - Redirect URL: `https://YOUR-PROJECT-REF.supabase.co/functions/v1/whoop/callback`
3. **Set the function secrets** (fill in your own values):
   ```sh
   supabase secrets set WHOOP_CLIENT_ID=... WHOOP_CLIENT_SECRET=... APP_URL=http://localhost:5173
   ```
   `APP_URL` is where the OAuth flow lands when it finishes — switch it to your deployed URL when you host the app.
4. **Deploy the function** from the repo root (config.toml already disables gateway JWT checks; the function verifies your session itself on every route except the OAuth callback):
   ```sh
   supabase functions deploy whoop
   ```
5. Sign in to the app and hit **Connect WHOOP** on the WHOOP card. The card syncs the last 14 days on each app load, or on demand with **Sync**.

Dev preview without any of the above: run the dev server and set `localStorage.setItem('whoop-demo', '1')` in the browser console — the card renders with fixture data (dev builds only).

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Start the dev server |
| `npm run build` | Typecheck and build for production |
| `npm test` | Run unit tests once |
| `npm run test:watch` | Run tests in watch mode |
| `npm run lint` | Lint with oxlint |
| `npm run preview` | Serve the production build |

## Layout

```
src/
  CutTracker.tsx      main screen (composition + interactions)
  plan.ts             the cut protocol: phases, bail signals, week/phase math
  theme.ts            chalkboard color palette + fonts
  types.ts            shared data model
  hooks/useCutData.ts state + localStorage persistence
  hooks/useWhoop.ts   WHOOP connection state + sync
  lib/format.ts       date + number input helpers
  lib/lifts.ts        lift progression grouping, deltas, PRs (pure, tested)
  lib/stats.ts        trend, weekly averages, insight copy (pure, tested)
  lib/storage.ts      localStorage load/save + payload validation
  lib/whoop.ts        WHOOP row mapping + Edge Function calls
  components/         Field, Mini stat card, WHOOP card, chart tooltip
supabase/
  schema.sql          full database schema (tables, RLS, grants)
  functions/whoop/    OAuth + sync Edge Function (aggregate.ts is pure + tested)
```

## Notes

- The weekly rate compares the current 7-day average against the previous week's; single weigh-ins are treated as noise.
- Stored payloads are validated on load, so hand-edited or corrupt `localStorage` data degrades to a clean slate instead of crashing.
