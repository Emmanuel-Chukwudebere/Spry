-- =============================================================================
-- 0007_plans_entitlements.sql
-- R-PRICE — 4-tier pricing ladder: plan enum values, profile billing columns,
-- usage_counters table (+ RLS), and the atomic increment_usage RPC.
-- Apply AFTER 0006_match_category_learning.sql.
-- NOT YET APPLIED LIVE (authored only) — the controller applies it.
--
-- !!! NON-TRANSACTIONAL GOTCHA — READ FIRST !!!
-- The three `alter type plan add value` statements below CANNOT run inside a
-- transaction block (Postgres forbids ALTER TYPE ... ADD VALUE in a txn). They
-- MUST be applied FIRST, on their own, OUTSIDE any transaction (via Supabase
-- execute_sql, NOT apply_migration), exactly like the tx_source pattern in
-- 0002 / APPLY_ORDER.md. Do NOT wrap them in DO/exception blocks — that
-- silently swallows the txn error. The REST of this file (columns, table, RLS,
-- RPC) then applies transactionally via apply_migration.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- STEP 1 (NON-TRANSACTIONAL, via execute_sql — apply BEFORE the rest):
-- Extend the plan enum with the three new paid tiers. 'free' and the LEGACY
-- 'paid' value already exist and are left untouched ('paid' maps to 'plus' at
-- the app layer via billing/entitlements.normalizePlan — do NOT remove it).
-- ---------------------------------------------------------------------------
alter type plan add value if not exists 'plus';
alter type plan add value if not exists 'pro';
alter type plan add value if not exists 'premium';

-- ---------------------------------------------------------------------------
-- STEP 2 (transactional, via apply_migration): everything below.
-- The three ALTER TYPE lines above are already applied in step 1; this file
-- documents them as the comment above and does NOT re-run them in a txn.
-- ---------------------------------------------------------------------------

-- Profile billing metadata (nullable — null on free / never-subscribed).
alter table profiles add column if not exists plan_period text;      -- 'monthly' | 'annual'
alter table profiles add column if not exists plan_renews_at timestamptz;

-- ---------------------------------------------------------------------------
-- usage_counters — per-period usage metering for entitlement enforcement.
-- One row per (user_id, metric, period): metric ∈ {'ingest','chat'}; period is
-- a month key 'YYYY-MM' (aiParsesPerMonth) or day key 'YYYY-MM-DD' (chatPerDay).
-- ---------------------------------------------------------------------------
create table if not exists usage_counters (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null,
  metric     text not null,
  period     text not null,
  count      int  not null default 0,
  updated_at timestamptz not null default now(),
  unique (user_id, metric, period)
);

-- RLS: owner-only, same pattern as every prior table.
alter table usage_counters enable row level security;

drop policy if exists "own usage_counters" on usage_counters;
create policy "own usage_counters" on usage_counters
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- increment_usage(p_user_id, p_metric, p_period, p_limit) → int
--
-- Atomic UPSERT-and-return: bumps the (user, metric, period) counter by 1 and
-- returns the NEW count in ONE statement. The app compares the returned count
-- to the plan limit, so the read-and-increment is race-free (two concurrent
-- requests cannot both read "under limit" then both write — the DB serializes
-- the upsert and each sees a distinct post-increment value).
--
-- p_limit is accepted for signature stability / future server-side capping but
-- the authoritative compare stays in the app (limits live in code, not the DB,
-- so the ladder can change without a migration).
--
-- SECURITY INVOKER (the default) so the caller's RLS on usage_counters
-- ("own usage_counters": auth.uid() = user_id) still applies — a definer
-- function would bypass RLS and could meter across tenants. search_path pinned
-- (advisor 0011_function_search_path_mutable). Also filters by p_user_id as
-- defense in depth.
--
-- Requires the unique (user_id, metric, period) constraint above as the
-- ON CONFLICT target.
-- ---------------------------------------------------------------------------
create or replace function public.increment_usage(
  p_user_id uuid,
  p_metric text,
  p_period text,
  p_limit int
)
returns int
language plpgsql
security invoker
set search_path = public
as $$
declare
  new_count int;
begin
  insert into usage_counters (user_id, metric, period, count, updated_at)
  values (p_user_id, p_metric, p_period, 1, now())
  on conflict (user_id, metric, period)
  do update set
    count      = usage_counters.count + 1,
    updated_at = now()
  where usage_counters.user_id = p_user_id
  returning count into new_count;

  return new_count;
end;
$$;
