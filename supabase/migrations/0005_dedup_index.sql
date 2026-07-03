-- =============================================================================
-- 0005_dedup_index.sql
-- Cross-source dedup uniqueness guard for Task R5.
-- Apply AFTER 0004_harden_functions.sql.
-- NOT YET APPLIED LIVE (authored only) — apply via apply_migration when ready.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- transactions_dedup_hash_unique
--
-- The dedup engine (lib/intelligence/dedup.ts) computes a deterministic
-- dedup_hash for each transaction. The SAME real-world transaction arriving via
-- SMS + receipt + WhatsApp normalises to the SAME hash (strongest signal:
-- normalized external_ref / bank session id), so this partial unique index is a
-- DATABASE-LEVEL backstop that prevents the same transaction being persisted
-- twice even if the application-layer dedup is bypassed or races.
--
-- SCOPED TO user_id: the hash is deterministic and NOT globally unique — two
-- DIFFERENT users can coincidentally produce the same hash (e.g. same amount +
-- minute + counterparty on the heuristic path, or a shared public ref). Scoping
-- the uniqueness to (user_id, dedup_hash) keeps one user's data from ever
-- colliding with another's.
--
-- PARTIAL (dedup_hash is not null): rows whose hash was never computed (e.g.
-- legacy/manual rows, or heuristic-basis rows the pipeline chose to leave
-- unkeyed) are NOT constrained — NULLs are simply excluded. This matters
-- because a heuristic-basis hash can legitimately collide for two DISTINCT
-- transactions (same amount+minute, no counterparty); the R7 pipeline should
-- persist dedup_hash only for high-confidence (external_ref basis) matches, or
-- after an areDuplicates() confirmation, and otherwise leave it null. The
-- conservative bias is: never let the index force-merge two genuinely distinct
-- transactions — a missed merge is user-correctable, a false merge hides money.
-- ---------------------------------------------------------------------------
create unique index if not exists transactions_dedup_hash_unique
  on transactions (user_id, dedup_hash)
  where dedup_hash is not null;
