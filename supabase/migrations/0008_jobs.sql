-- =============================================================================
-- 0008_jobs.sql
-- R13 — Background jobs persistence.
-- Creates the tables the scheduled sweeps write into:
--   detected_subscriptions  (recurring-scan job)
--   nudges                  (nudges + monthly-summary jobs)
--   monthly_summaries       (monthly-summary job)
-- and a unique index on fx_rates so the fx-refresh job can UPSERT one current
-- row per (base, quote) instead of appending duplicates.
-- Apply AFTER 0007_plans_entitlements.sql. Fully transactional (no ALTER TYPE),
-- so it applies via apply_migration in one shot.
--
-- WRITER MODEL (the important security note):
--   These tables are populated EXCLUSIVELY by the cron sweeps, which run under
--   the SUPABASE SERVICE ROLE (bypasses RLS) — a cron request has no user
--   session, so the owner-only anon client could never write another user's
--   row. The RLS policies below therefore grant AUTHENTICATED users READ of
--   their OWN rows only (and, for nudges, UPDATE of their own status so the app
--   can mark a nudge read/dismissed). No authenticated INSERT/DELETE policy
--   exists on any of these tables, mirroring the fx_rates design in 0003.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- detected_subscriptions — recurring/"leak" charges the scan job found.
-- One CURRENT row per (user_id, merchant_key, currency); the job UPSERTs to
-- refresh monthly_cents / occurrences / last_charged_on as new charges arrive.
-- ---------------------------------------------------------------------------
create table if not exists detected_subscriptions (
  id              uuid primary key default gen_random_uuid() not null,
  user_id         uuid not null,
  merchant_key    text not null,          -- normalized merchant (stable group id)
  merchant        text not null,          -- human-readable label
  currency        text not null,
  monthly_cents   integer not null,       -- representative (median) charge, minor units
  occurrences     integer not null,
  cadence_days    integer not null,
  last_charged_on date not null,
  detected_at     timestamp with time zone not null default now(),
  unique (user_id, merchant_key, currency)
);

alter table detected_subscriptions enable row level security;

drop policy if exists "own detected_subscriptions read" on detected_subscriptions;
create policy "own detected_subscriptions read"
  on detected_subscriptions
  for select
  using (auth.uid() = user_id);
-- No authenticated insert/update/delete: the service-role scan job is the only writer.

create index if not exists detected_subscriptions_user_idx
  on detected_subscriptions (user_id);

-- ---------------------------------------------------------------------------
-- nudges — deterministic coaching prompts (budget over, on-track-to-overspend,
-- new recurring charge, monthly recap). Amounts live in `data` (minor units);
-- title/body carry NO currency formatting (client formats — same rule as the
-- rest of the backend). `dedup_key` is stable per (kind, subject, period) so a
-- given nudge fires at most once — the unique(user_id, dedup_key) + an
-- ON CONFLICT DO NOTHING insert makes the sweep idempotent (safe to re-run).
-- ---------------------------------------------------------------------------
create table if not exists nudges (
  id         uuid primary key default gen_random_uuid() not null,
  user_id    uuid not null,
  kind       text not null,          -- 'budget_over' | 'budget_projection' | 'new_subscription' | 'monthly_recap'
  title      text not null,
  body       text not null,
  dedup_key  text not null,          -- stable idempotency key per (kind, subject, period)
  data       jsonb,                  -- structured payload; money in integer minor units
  status     text not null default 'unread',   -- 'unread' | 'read' | 'dismissed'
  created_at timestamp with time zone not null default now(),
  unique (user_id, dedup_key)
);

alter table nudges enable row level security;

drop policy if exists "own nudges read" on nudges;
create policy "own nudges read"
  on nudges
  for select
  using (auth.uid() = user_id);

-- Users may UPDATE their own nudges (to flip status → read/dismissed). The
-- WITH CHECK keeps the row owned by the same user (cannot reassign user_id).
drop policy if exists "own nudges update" on nudges;
create policy "own nudges update"
  on nudges
  for update
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);
-- No authenticated insert/delete: the service-role jobs are the only inserters.

create index if not exists nudges_user_status_idx
  on nudges (user_id, status);

-- ---------------------------------------------------------------------------
-- monthly_summaries — prior-month recap per user (income/expense/net + top
-- categories). One row per (user_id, month); the job UPSERTs so a re-run
-- overwrites rather than duplicates.
-- ---------------------------------------------------------------------------
create table if not exists monthly_summaries (
  id             uuid primary key default gen_random_uuid() not null,
  user_id        uuid not null,
  month          text not null,          -- YYYY-MM
  currency       text not null,
  income_cents   integer not null,
  expense_cents  integer not null,
  net_cents      integer not null,       -- income - expense (transfers excluded)
  top_categories jsonb,                  -- [{categoryId, categoryName, spentCents, pct}]
  created_at     timestamp with time zone not null default now(),
  unique (user_id, month)
);

alter table monthly_summaries enable row level security;

drop policy if exists "own monthly_summaries read" on monthly_summaries;
create policy "own monthly_summaries read"
  on monthly_summaries
  for select
  using (auth.uid() = user_id);
-- No authenticated insert/update/delete: the service-role summary job is the only writer.

create index if not exists monthly_summaries_user_month_idx
  on monthly_summaries (user_id, month);

-- ---------------------------------------------------------------------------
-- fx_rates: enable UPSERT of one CURRENT row per (base, quote).
-- The table was append-only (0002); the fx-refresh job wants "latest wins".
-- First collapse any pre-existing duplicates (keep the newest by captured_at,
-- tie-break by id) so the unique index can be created safely, then add it.
-- getFxRates() reads all rows for a quote and fxPosition() takes the first
-- match by base — with one row per pair that is now unambiguous.
-- ---------------------------------------------------------------------------
delete from fx_rates a
  using fx_rates b
 where a.base = b.base
   and a.quote = b.quote
   and (a.captured_at < b.captured_at
        or (a.captured_at = b.captured_at and a.id < b.id));

create unique index if not exists fx_rates_base_quote_uq
  on fx_rates (base, quote);
