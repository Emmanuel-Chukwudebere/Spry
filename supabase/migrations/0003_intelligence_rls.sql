-- =============================================================================
-- 0003_intelligence_rls.sql
-- RLS policies for new tables introduced in 0002_intelligence_core.sql.
-- Follows the same owner-only pattern as 0001_rls.sql.
-- Apply AFTER 0002_intelligence_core.sql.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- raw_captures: owner-only (append-only audit; no delete via user auth)
-- ---------------------------------------------------------------------------
alter table raw_captures enable row level security;

-- raw_captures is APPEND-ONLY (AML: immutable, retained, producible in 72h).
-- Users may INSERT and SELECT their own rows, but NOT update or delete them.
create policy "raw_captures insert own"
  on raw_captures
  for insert
  with check (auth.uid() = user_id);

create policy "raw_captures select own"
  on raw_captures
  for select
  using (auth.uid() = user_id);
-- No update/delete policy: authenticated users cannot mutate audit rows.
-- Service role (bypasses RLS) handles any admin correction.

-- ---------------------------------------------------------------------------
-- category_learning: owner-only
-- ---------------------------------------------------------------------------
alter table category_learning enable row level security;

create policy "own category_learning"
  on category_learning
  for all
  using  (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- fx_rates: shared reference data — NO user_id column.
--
-- Design intent:
--   - Any authenticated user may READ fx_rates (needed for FX conversion in
--     the money engine and coach API).
--   - INSERT / UPDATE / DELETE are intentionally blocked for normal auth users.
--     Writes happen exclusively via service role (Supabase Edge Function / cron
--     job that refreshes rates), which bypasses RLS.
--   - This prevents a user from poisoning the shared rate cache.
-- ---------------------------------------------------------------------------
alter table fx_rates enable row level security;

-- Allow authenticated users to read all rows
create policy "authenticated read fx_rates"
  on fx_rates
  for select
  to authenticated
  using (true);

-- No insert/update/delete policies are defined for authenticated users.
-- The service role (bypasses RLS) is the only writer.
