-- =============================================================================
-- 0006_match_category_learning.sql
-- R9 — Learned-categorization RPCs for lib/intelligence/learn-store.ts.
-- Apply AFTER 0005_dedup_index.sql.
-- NOT YET APPLIED LIVE (authored only) — the controller applies via apply_migration.
--
-- Two functions, both SECURITY INVOKER (the default) so the caller's RLS on
-- category_learning ("own category_learning": auth.uid() = user_id) still
-- applies. We DO NOT use SECURITY DEFINER: a definer function would run as the
-- owner and bypass RLS, which could leak one user's learned categories to
-- another. Both functions ALSO filter explicitly by p_user_id as defense in
-- depth, so even if invoked by the service role they only ever touch one user's
-- rows.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- upsert_category_learning
--
-- Atomic UPSERT keyed on (user_id, merchant_pattern):
--   - existing row  → bump weight by 1, overwrite category_id + embedding, touch
--                     updated_at (the user's LATEST correction wins the category,
--                     while weight records how often they've reinforced it).
--   - new pattern   → insert with weight 1.
--
-- Doing the read-modify-write in SQL (ON CONFLICT) makes the weight increment
-- atomic — concurrent corrections for the same merchant cannot lose an update
-- the way a JS read-then-write could.
--
-- Requires the partial unique index below so ON CONFLICT has a target.
-- ---------------------------------------------------------------------------

-- Uniqueness target for the upsert. Scoped per user: the same merchant_pattern
-- for two DIFFERENT users are distinct rows (tenant isolation).
create unique index if not exists category_learning_user_pattern_uidx
  on category_learning (user_id, merchant_pattern);

create or replace function public.upsert_category_learning(
  p_user_id uuid,
  p_merchant_pattern text,
  p_category_id uuid,
  p_embedding vector(1024)
)
returns void
language sql
security invoker
as $$
  insert into category_learning (user_id, merchant_pattern, category_id, weight, embedding, updated_at)
  values (p_user_id, p_merchant_pattern, p_category_id, 1, p_embedding, now())
  on conflict (user_id, merchant_pattern)
  do update set
    weight      = category_learning.weight + 1,
    category_id = excluded.category_id,
    embedding   = excluded.embedding,
    updated_at  = now();
$$;

-- ---------------------------------------------------------------------------
-- match_category_learning
--
-- pgvector cosine nearest-neighbour search over ONE user's learned patterns.
-- Returns each match's merchant_pattern, category_id, weight, and cosine
-- SIMILARITY (0..1, 1 = identical) computed as 1 - (embedding <=> query).
-- (`<=>` is pgvector's cosine DISTANCE operator; similarity = 1 - distance.)
--
-- The application layer (lib/intelligence/learn.ts) applies the similarity
-- threshold + exact-match precedence + conservative null bias; this function
-- just returns the top-k neighbours for the CALLING user.
--
-- TENANT SAFETY: filtered by p_user_id AND SECURITY INVOKER (RLS applies), so it
-- can never return another user's rows. Ordering by the distance operator lets
-- the ivfflat cosine index (category_learning_embedding_idx) accelerate it.
-- ---------------------------------------------------------------------------
create or replace function public.match_category_learning(
  p_user_id uuid,
  query_embedding vector(1024),
  match_count int
)
returns table (
  merchant_pattern text,
  category_id uuid,
  weight numeric,
  similarity double precision
)
language sql
stable
security invoker
as $$
  select
    cl.merchant_pattern,
    cl.category_id,
    cl.weight,
    1 - (cl.embedding <=> query_embedding) as similarity
  from category_learning cl
  where cl.user_id = p_user_id
    and cl.embedding is not null
  order by cl.embedding <=> query_embedding
  limit greatest(match_count, 1);
$$;

-- ---------------------------------------------------------------------------
-- Harden search_path (advisor 0011_function_search_path_mutable, applied 2026-07-06).
-- A mutable search_path lets a caller's role shadow objects; pin it. Applied live.
-- ---------------------------------------------------------------------------
alter function public.upsert_category_learning(uuid, text, uuid, vector) set search_path = public;
alter function public.match_category_learning(uuid, vector, int) set search_path = public;
