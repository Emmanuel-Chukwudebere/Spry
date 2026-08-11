-- =============================================================================
-- 0011_referral_attribution.sql
-- Growth attribution ONLY — deliberately not a referral programme.
-- Apply AFTER 0010_debts.sql.
-- FULLY TRANSACTIONAL: two nullable columns + two indexes. No ALTER TYPE, so this
-- applies in one shot via apply_migration (contrast 0002 / 0007, whose enum
-- ADD VALUEs had to run outside a txn first).
-- =============================================================================
--
-- WHY THIS IS TWO COLUMNS AND NOT A FEATURE
--
-- A referral programme needs codes, attribution rules, fraud limits, a reward
-- ledger and a payout path. None of that is built here on purpose: referrals only
-- work once a referred user reliably reaches value, and today the path from
-- install to "Spry sorted something for me" runs through onboarding that is not
-- designed and email capture that is not wired. Shipping invites before that lands
-- spends the most motivated users' goodwill on a first run that does not convert,
-- and each of their friends is a one-shot.
--
-- There is also a pricing conflict: the usual reward is a free month, but Spry's
-- free tier is meant to be genuinely useful, so the reward has to be paid-tier
-- access — which couples the programme to entitlements.
--
-- So this migration captures the DATA a decision would need, at near-zero cost. If
-- referrals never ship, two nullable columns is the whole waste. If they do, the
-- evidence for whether they work is already collected rather than guessed.
--
-- BOTH COLUMNS ARE NULLABLE AND HAVE NO DEFAULT. Attribution is genuinely unknown
-- for most signups (direct visits, pasted links, stripped referrers), and a
-- default like 'direct' would launder "we don't know" into "we know it was
-- direct" — which is exactly the kind of confident-but-wrong data that produces a
-- bad growth decision later.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- profiles: where this user came from
-- ---------------------------------------------------------------------------

-- Free-text campaign/channel marker, taken from ?ref= on the landing page and
-- carried through signup. TEXT rather than an enum: marketing invents channels
-- faster than migrations ship, and an unknown value must be recorded, not
-- rejected. Callers are responsible for trimming/lowercasing and for a length cap
-- (this is user-influenced input from a query string, so treat it as untrusted —
-- it is never rendered as HTML and never used in a query predicate unescaped).
alter table profiles
  add column if not exists referral_source text;

-- The referring USER, when the ?ref= value resolved to a real account.
--
-- Separate from referral_source because they answer different questions:
-- referral_source says which CHANNEL ("twitter", "launch-thread"), referred_by
-- says which PERSON. A signup can have either, both, or neither.
--
-- No FK to auth.users:
--   * profiles.id already references the auth user, and the app writes this via
--     the service role at signup, so referential integrity is enforced in code at
--     the one place that sets it;
--   * a hard FK would make deleting a referrer's account either fail or cascade
--     into other people's rows — and a referral is a historical fact that should
--     survive the referrer leaving.
-- A dangling uuid here is acceptable; a deleted user's referrals disappearing is
-- not.
alter table profiles
  add column if not exists referred_by uuid;

-- ---------------------------------------------------------------------------
-- Indexes
-- ---------------------------------------------------------------------------

-- "How many signups did each channel bring?" — the only query this table needs to
-- answer for now. Partial, because the majority of rows will be NULL and there is
-- no reason to index unknowns.
create index if not exists profiles_referral_source_idx
  on profiles (referral_source)
  where referral_source is not null;

-- "Who did this user bring in?" — the query a reward calculation would start from,
-- and the one that makes the data worth collecting at all.
create index if not exists profiles_referred_by_idx
  on profiles (referred_by)
  where referred_by is not null;

-- ---------------------------------------------------------------------------
-- RLS
-- ---------------------------------------------------------------------------

-- No new policies. These columns live on `profiles`, which already has
-- RLS enabled and the "own profile" policy (auth.uid() = id) from 0001_rls.sql, so
-- both are readable and writable only by their owner and by the service role.
--
-- Worth stating explicitly: a user CAN see their own referred_by, and cannot see
-- anyone else's row — so this adds no way to discover who referred whom across
-- accounts. A future "you invited 3 people" surface must therefore go through a
-- SECURITY DEFINER function or the service role, not a direct select, because the
-- owner policy correctly forbids reading the rows of the people they referred.

-- No semicolons inside these comment strings. It is valid SQL — Postgres parses
-- quotes correctly — but naive tooling that splits a migration on ';' would cut
-- the literal in half and fail with a syntax error that points nowhere useful.
comment on column profiles.referral_source is
  'Growth channel from ?ref= at signup. Untrusted query-string input, nullable because attribution is usually unknown. NOT part of a referral programme.';
comment on column profiles.referred_by is
  'The referring user''s id, when ?ref= resolved to a real account. No FK: a referral is a historical fact that must survive the referrer deleting their account.';
