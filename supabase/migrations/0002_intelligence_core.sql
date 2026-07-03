-- =============================================================================
-- 0002_intelligence_core.sql
-- Ingestion + intelligence schema deltas for Task R1.
-- Extends: profiles, accounts, transactions.
-- Creates: raw_captures, category_learning (pgvector), fx_rates.
-- Apply AFTER 0001_rls.sql.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- pgvector extension (required for category_learning.embedding)
-- ---------------------------------------------------------------------------
create extension if not exists vector;

-- ---------------------------------------------------------------------------
-- New enums
-- ---------------------------------------------------------------------------

-- plan enum (free/paid tier gating on profiles)
do $$ begin
  create type plan as enum ('free', 'paid');
exception when duplicate_object then null;
end $$;

-- review_status enum for AI-extracted transactions
do $$ begin
  create type review_status as enum ('auto', 'pending', 'confirmed', 'rejected');
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- Extend tx_source enum with new ingestion channels.
-- IMPORTANT: ALTER TYPE ... ADD VALUE cannot run inside a transaction block.
-- These two statements MUST be applied on their own, OUTSIDE any transaction
-- (e.g. via Supabase execute_sql), BEFORE the rest of this migration.
-- Do NOT wrap in DO/exception blocks — that silently swallows the txn error.
-- ---------------------------------------------------------------------------
alter type tx_source add value if not exists 'sms';
alter type tx_source add value if not exists 'whatsapp';

-- ---------------------------------------------------------------------------
-- profiles: NGN default, country, plan
-- ---------------------------------------------------------------------------
alter table profiles
  alter column currency set default 'NGN';

-- Update existing rows that still carry the old USD default
update profiles set currency = 'NGN' where currency = 'USD';

alter table profiles
  add column if not exists country text not null default 'NG';

alter table profiles
  add column if not exists plan plan not null default 'free';

-- ---------------------------------------------------------------------------
-- accounts: institution, account_ref, is_own
-- ---------------------------------------------------------------------------
alter table accounts
  add column if not exists institution text;

alter table accounts
  add column if not exists account_ref text;

alter table accounts
  add column if not exists is_own boolean not null default true;

-- ---------------------------------------------------------------------------
-- transactions: multi-currency, transfer linking, dedup, AI metadata, tax
-- ---------------------------------------------------------------------------

-- Multi-currency fields
alter table transactions
  add column if not exists currency text not null default 'NGN';

alter table transactions
  add column if not exists original_amount_cents integer;

alter table transactions
  add column if not exists original_currency text;

alter table transactions
  add column if not exists fx_rate numeric;

-- Self-transfer netting (links two legs of a transfer between own accounts)
alter table transactions
  add column if not exists is_transfer boolean not null default false;

alter table transactions
  add column if not exists transfer_group_id uuid;

-- Cross-source deduplication
alter table transactions
  add column if not exists external_ref text;

alter table transactions
  add column if not exists dedup_hash text;

-- AI extraction quality metadata
alter table transactions
  add column if not exists confidence numeric;

alter table transactions
  add column if not exists review_status review_status not null default 'pending';

-- Counterparty (vendor/person extracted from SMS/receipt)
alter table transactions
  add column if not exists counterparty text;

-- Tax intelligence
alter table transactions
  add column if not exists tax_deductible boolean;

alter table transactions
  add column if not exists tax_note text;

-- ---------------------------------------------------------------------------
-- raw_captures (NEW)
-- Append-only audit log for all ingestion events.
-- AML-friendly: records are never deleted; producible in 72h.
-- ---------------------------------------------------------------------------
create table if not exists raw_captures (
  id                    uuid primary key default gen_random_uuid() not null,
  user_id               uuid not null,
  channel               text not null,          -- 'sms' | 'receipt' | 'voice' | 'whatsapp' | 'manual'
  raw_text              text,
  media_path            text,                   -- Supabase Storage path
  parsed_transaction_id uuid,                   -- FK to transactions.id (nullable until accepted)
  model                 text,                   -- e.g. "mistral-small-latest"
  confidence            numeric,                -- 0..1
  created_at            timestamp with time zone default now() not null
);

-- ---------------------------------------------------------------------------
-- category_learning (NEW, pgvector)
-- Per-user learned categorization — the long-term moat.
-- embedding is vector(1024) for Mistral embed-3.
-- ---------------------------------------------------------------------------
create table if not exists category_learning (
  id               uuid primary key default gen_random_uuid() not null,
  user_id          uuid not null,
  merchant_pattern text not null,
  category_id      uuid,
  weight           numeric not null default 1,
  embedding        vector(1024),               -- Mistral embed-3, dimension 1024
  updated_at       timestamp with time zone default now() not null
);

-- IVFFlat index for approximate nearest-neighbour lookups (cosine distance).
-- Created lazily here; re-create with higher lists if data grows significantly.
create index if not exists category_learning_embedding_idx
  on category_learning
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

-- ---------------------------------------------------------------------------
-- fx_rates (NEW)
-- Shared reference data — no user_id. Populated by service role / cron only.
-- rate_cents = minor units of quote per 1 unit of base
-- (e.g. base=USD, quote=NGN, rate_cents=161200 → ₦1612.00 per $1)
-- ---------------------------------------------------------------------------
create table if not exists fx_rates (
  id           uuid primary key default gen_random_uuid() not null,
  base         text not null,
  quote        text not null,
  rate_cents   integer not null,
  source       text,
  captured_at  timestamp with time zone default now() not null
);
