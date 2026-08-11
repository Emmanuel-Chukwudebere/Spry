-- =============================================================================
-- 0012_email_capture.sql
-- Inbound email capture: the per-user alias, the sender allowlist, and the
-- raw_captures columns the email path needs.
-- Apply AFTER 0011_referral_attribution.sql.
-- FULLY TRANSACTIONAL. One ALTER TYPE is required and is documented at the bottom
-- as a SEPARATE non-transactional step — read that before applying.
-- =============================================================================
--
-- DESIGN, in one paragraph: a user forwards their bank mail to an unguessable
-- address (`u-7f3a9c2e4b1d@in.usespry.xyz`). Cloudflare Email Routing hands the
-- message to a Worker, which POSTs it to /api/ingest/email. The RECIPIENT address
-- carries the identity — never the From header, which is unauthenticated and
-- trivially spoofed. See docs/Email-Capture-and-Onboarding.md §1.2 for why that
-- distinction is load-bearing in a money app.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- profiles: the inbound alias
-- ---------------------------------------------------------------------------

-- The LOCAL PART only (e.g. 'u-7f3a9c2e4b1d'), not the full address. Storing just
-- the token means the domain can change (in.usespry.xyz -> anything) without
-- rewriting every row, and the webhook's lookup is an exact match on one column.
alter table profiles
  add column if not exists inbox_alias text;

-- Rotation support. If a user pastes their alias into a public thread they need a
-- new one WITHOUT losing history, which is why the alias is a stored nullable
-- column rather than derived from user_id — a derived alias could never be
-- rotated, which is the argument against the neater-looking option.
alter table profiles
  add column if not exists inbox_alias_rotated_at timestamptz;

-- Unique and indexed: every inbound message does exactly one lookup on this.
-- Partial, because the column is null until onboarding generates it.
create unique index if not exists profiles_inbox_alias_key
  on profiles (inbox_alias)
  where inbox_alias is not null;

-- Defence in depth against a weak generator. 12 hex chars is ~48 bits; the CHECK
-- refuses anything shorter or outside the safe local-part charset, so a future
-- caller cannot accidentally create a guessable alias like 'u-1'.
do $$ begin
  alter table profiles
    add constraint profiles_inbox_alias_shape
    check (inbox_alias is null or inbox_alias ~ '^u-[a-f0-9]{12,}$');
exception when duplicate_object then null;
end $$;

-- ---------------------------------------------------------------------------
-- inbox_senders: the allowlist
-- ---------------------------------------------------------------------------
--
-- The alias stops an attacker injecting into SOMEONE ELSE's ledger. It does not
-- stop a leaked alias, so a first forward from an unrecognised sender is captured
-- but HELD for review rather than silently trusted.
--
-- Also gates on the message's own SPF/DKIM/DMARC result. Note that a *forwarded*
-- bank mail legitimately fails SPF — the forwarder is not the bank — which is
-- exactly why a failure routes to review instead of rejection.

create table if not exists inbox_senders (
  id            uuid primary key default gen_random_uuid() not null,
  user_id       uuid not null,
  -- Normalised by the caller: trimmed and lowercased. Compared for equality only.
  email         text not null,
  -- pending | trusted | blocked
  status        text not null default 'pending',
  first_seen_at timestamptz default now() not null,
  approved_at   timestamptz,
  -- How many messages have arrived from this sender. Cheap abuse signal: a
  -- 'pending' sender with a high count is someone hammering a leaked alias.
  message_count integer not null default 0,
  unique (user_id, email)
);

do $$ begin
  alter table inbox_senders
    add constraint inbox_senders_status_check
    check (status in ('pending', 'trusted', 'blocked'));
exception when duplicate_object then null;
end $$;

-- The webhook's hot path: "is this sender trusted for this user?"
create index if not exists inbox_senders_user_status_idx
  on inbox_senders (user_id, status);

alter table inbox_senders enable row level security;

-- Owner-only, full CRUD: the user approves or blocks their own senders, which is
-- the whole point of the allowlist being visible to them.
create policy "own inbox_senders"
  on inbox_senders
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- ---------------------------------------------------------------------------
-- raw_captures: status, idempotency, attachments
-- ---------------------------------------------------------------------------

-- processed | held_pending_sender | locked | failed
--
-- 'locked' is a password-protected PDF. Spry NEVER asks for the password (that
-- secret is PII and a banking credential — see the doc's §1.4), so the row is
-- stored, the user is told which file could not be read, and the alert path is
-- offered instead. Storing rather than dropping means nothing of theirs is lost.
alter table raw_captures
  add column if not exists status text not null default 'processed';

do $$ begin
  alter table raw_captures
    add constraint raw_captures_status_check
    check (status in ('processed', 'held_pending_sender', 'locked', 'failed'));
exception when duplicate_object then null;
end $$;

-- RFC 5322 Message-ID. NOT decoration: providers retry webhook deliveries, and
-- without an idempotency key a retry re-posts every transaction in the message.
-- Unique PER USER rather than globally — the same forwarded bank mail can
-- legitimately reach two different Spry users.
alter table raw_captures
  add column if not exists message_id text;

create unique index if not exists raw_captures_user_message_id_key
  on raw_captures (user_id, message_id)
  where message_id is not null;

-- The sender, for the allowlist decision and for showing provenance in the UI.
alter table raw_captures
  add column if not exists from_email text;

alter table raw_captures
  add column if not exists attachment_count integer not null default 0;

-- Which captures are waiting on a sender approval — the query the "is that you?"
-- prompt runs, and the one that releases the held rows once approved.
create index if not exists raw_captures_user_status_idx
  on raw_captures (user_id, status)
  where status <> 'processed';

comment on column profiles.inbox_alias is
  'Local part of the per-user inbound address (u-<hex>). The RECIPIENT address is the identity; the From header is never trusted for routing.';
comment on column raw_captures.status is
  'processed | held_pending_sender | locked | failed. locked = encrypted PDF; Spry never asks for the password.';
comment on column raw_captures.message_id is
  'RFC 5322 Message-ID, unique per user. Idempotency key: without it a webhook retry double-posts every transaction.';

-- =============================================================================
-- SEPARATE NON-TRANSACTIONAL STEP — run BEFORE this file, via execute_sql:
--
--   alter type tx_source add value if not exists 'email';
--
-- Postgres forbids ALTER TYPE ... ADD VALUE inside a transaction block, so it
-- CANNOT live in this file (apply_migration wraps everything in a txn). This is
-- the same pattern as 0002's tx_source additions and 0007's plan additions — see
-- APPLY_ORDER.md. Do NOT wrap it in a DO/exception block: that swallows the
-- transaction error and leaves the enum silently unextended.
-- =============================================================================
