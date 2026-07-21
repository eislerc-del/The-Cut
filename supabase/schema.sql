-- The Cut — Supabase schema
-- Mirrors the app's data model (src/types.ts): daily entries, per-user settings,
-- and weekly bail signals. All rows are scoped to the signed-in user via RLS.
--
-- Postgres 15+. Uses the moddatetime extension (bundled with Supabase) to keep
-- updated_at current.

create extension if not exists moddatetime with schema extensions;

-- ---------------------------------------------------------------------------
-- Daily log entries (one row per user per day)
-- ---------------------------------------------------------------------------
create table public.entries (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  entry_date date not null,
  weight     numeric check (weight > 0 and weight < 1000),
  cals       numeric check (cals > 0 and cals < 20000),
  protein    numeric check (protein > 0 and protein < 1000),
  steps      numeric check (steps > 0 and steps < 200000),
  lifted     boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, entry_date)
);

comment on table public.entries is 'Daily weigh-in and habit log; weight is the only field the app requires.';

create trigger entries_set_updated_at
  before update on public.entries
  for each row execute function extensions.moddatetime (updated_at);

-- ---------------------------------------------------------------------------
-- Per-user settings (single row per user)
-- ---------------------------------------------------------------------------
create table public.settings (
  user_id      uuid not null default auth.uid() primary key references auth.users (id) on delete cascade,
  start_date   date,
  start_weight numeric check (start_weight > 0 and start_weight < 1000),
  goal         numeric check (goal > 0 and goal < 1000),
  manual_phase smallint check (manual_phase between 1 and 3),
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

comment on table public.settings is 'Cut plan settings: start point, goal weight, and manually advanced phase.';

create trigger settings_set_updated_at
  before update on public.settings
  for each row execute function extensions.moddatetime (updated_at);

-- ---------------------------------------------------------------------------
-- Weekly bail signals (one row per user per plan week)
-- ---------------------------------------------------------------------------
create table public.bail_signals (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  week       smallint not null check (week between 1 and 1000),
  strength   boolean not null default false,
  dizzy      boolean not null default false,
  sleep      boolean not null default false,
  food       boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, week)
);

comment on table public.bail_signals is 'Weekly overreach checklist; 2+ true flags means advance to the next phase.';

create trigger bail_signals_set_updated_at
  before update on public.bail_signals
  for each row execute function extensions.moddatetime (updated_at);

-- ---------------------------------------------------------------------------
-- Row Level Security: every user sees and edits only their own rows
-- ---------------------------------------------------------------------------
alter table public.entries enable row level security;
alter table public.settings enable row level security;
alter table public.bail_signals enable row level security;

create policy "entries_select_own" on public.entries
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "entries_insert_own" on public.entries
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "entries_update_own" on public.entries
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "entries_delete_own" on public.entries
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "settings_select_own" on public.settings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "settings_insert_own" on public.settings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "settings_update_own" on public.settings
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "settings_delete_own" on public.settings
  for delete to authenticated using ((select auth.uid()) = user_id);

create policy "bail_signals_select_own" on public.bail_signals
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "bail_signals_insert_own" on public.bail_signals
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "bail_signals_update_own" on public.bail_signals
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "bail_signals_delete_own" on public.bail_signals
  for delete to authenticated using ((select auth.uid()) = user_id);

-- ---------------------------------------------------------------------------
-- Data API exposure. Since April 2026, new tables in public are NOT granted to
-- API roles automatically. Only authenticated users need access; anon gets none.
-- ---------------------------------------------------------------------------
grant select, insert, update, delete on table public.entries to authenticated;
grant select, insert, update, delete on table public.settings to authenticated;
grant select, insert, update, delete on table public.bail_signals to authenticated;

-- ===========================================================================
-- WHOOP integration (added later — safe to run this section on its own)
-- Tokens and OAuth state are service-role only: no policies, no grants, so the
-- Data API can never reach them. Daily metrics are readable by their owner;
-- only the whoop Edge Function (service role) writes them.
-- ===========================================================================

-- OAuth tokens, one WHOOP connection per user
create table public.whoop_connections (
  user_id       uuid not null primary key references auth.users (id) on delete cascade,
  access_token  text not null,
  refresh_token text not null,
  expires_at    timestamptz not null,
  created_at    timestamptz not null default now(),
  updated_at    timestamptz not null default now()
);

comment on table public.whoop_connections is 'WHOOP OAuth tokens; service-role only, never exposed to the Data API.';

create trigger whoop_connections_set_updated_at
  before update on public.whoop_connections
  for each row execute function extensions.moddatetime (updated_at);

alter table public.whoop_connections enable row level security;

-- Short-lived CSRF state for the OAuth redirect dance
create table public.whoop_oauth_states (
  state      text not null primary key,
  user_id    uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

comment on table public.whoop_oauth_states is 'Pending OAuth authorize requests; rows expire after 10 minutes and are deleted on use.';

alter table public.whoop_oauth_states enable row level security;

-- One row per user per day of synced WHOOP metrics
create table public.whoop_daily (
  user_id           uuid not null references auth.users (id) on delete cascade,
  day               date not null,
  recovery_score    smallint check (recovery_score between 0 and 100),
  hrv_ms            numeric check (hrv_ms > 0),
  resting_hr        smallint check (resting_hr between 20 and 250),
  sleep_performance smallint check (sleep_performance between 0 and 100),
  sleep_hours       numeric check (sleep_hours >= 0 and sleep_hours < 24),
  strain            numeric check (strain >= 0 and strain <= 21),
  calories_burned   integer check (calories_burned >= 0),
  lifted            boolean not null default false,
  updated_at        timestamptz not null default now(),
  primary key (user_id, day)
);

comment on table public.whoop_daily is 'Per-day WHOOP metrics synced by the whoop Edge Function; read-only for the owner.';

alter table public.whoop_daily enable row level security;

create policy "whoop_daily_select_own" on public.whoop_daily
  for select to authenticated using ((select auth.uid()) = user_id);

-- Owners read their rows; all writes go through the Edge Function's service role
grant select on table public.whoop_daily to authenticated;

-- ===========================================================================
-- Exercise lift log (added later — safe to run this section on its own)
-- Top set per user per day per exercise, mirroring Data.lifts in src/types.ts.
-- ===========================================================================
create table public.lifts (
  user_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  lift_date  date not null,
  exercise   text not null check (char_length(exercise) between 1 and 80),
  weight     numeric not null check (weight > 0 and weight < 3000),
  reps       smallint check (reps between 1 and 100),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (user_id, lift_date, exercise)
);

comment on table public.lifts is 'Top set logged per exercise per day; drives the lift progression card.';

create trigger lifts_set_updated_at
  before update on public.lifts
  for each row execute function extensions.moddatetime (updated_at);

alter table public.lifts enable row level security;

create policy "lifts_select_own" on public.lifts
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "lifts_insert_own" on public.lifts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "lifts_update_own" on public.lifts
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "lifts_delete_own" on public.lifts
  for delete to authenticated using ((select auth.uid()) = user_id);

grant select, insert, update, delete on table public.lifts to authenticated;
