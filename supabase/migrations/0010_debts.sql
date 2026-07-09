-- =============================================================================
-- 0010_debts.sql
-- R15 — Loan / debt tracking. Money the user is OWED and money they OWE, plus a
-- daily reminder sweep (rides on the R13 nudge+cron infra; nudges.kind is
-- free-text so 'debt_due'/'debt_overdue' need NO schema change there).
--
-- Mirrors the goals table's owner-only CRUD model: the request-scoped anon RLS
-- client is the tenant boundary (auth.uid() = user_id) for full read/write. The
-- reminder sweep reads debts via the SERVICE ROLE (R13), user-scoped in code.
-- Money is integer minor units (kobo/cents). Apply AFTER 0009. Fully transactional.
-- =============================================================================

-- direction: is this money owed TO the user, or money the user OWES?
do $$ begin
  create type debt_direction as enum ('owed_to_me', 'i_owe');
exception when duplicate_object then null;
end $$;

-- status lifecycle: open → partial (some paid) → settled. 'written_off' = given up on.
do $$ begin
  create type debt_status as enum ('open', 'partial', 'settled', 'written_off');
exception when duplicate_object then null;
end $$;

create table if not exists debts (
  id             uuid primary key default gen_random_uuid() not null,
  user_id        uuid not null,
  direction      debt_direction not null,
  counterparty   text not null,               -- who owes / is owed (person or entity)
  principal_cents integer not null,           -- original amount, minor units (> 0)
  paid_cents     integer not null default 0,  -- cumulative repaid, minor units (>= 0)
  currency       text not null default 'NGN',
  status         debt_status not null default 'open',
  due_date       date,                        -- nullable: not all informal loans have one
  note           text,
  created_at     timestamp with time zone not null default now(),
  updated_at     timestamp with time zone not null default now(),
  -- Money invariants enforced in the DB as a backstop to the app validation.
  constraint debts_principal_positive check (principal_cents > 0),
  constraint debts_paid_nonneg check (paid_cents >= 0),
  constraint debts_paid_not_over check (paid_cents <= principal_cents)
);

-- RLS: owner-only full CRUD (same pattern as goals). auth.uid() = user_id is the
-- tenant boundary. The R13 reminder sweep uses the service role (bypasses RLS)
-- and scopes by user_id in code.
alter table debts enable row level security;

drop policy if exists "own debts" on debts;
create policy "own debts"
  on debts
  for all
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Reminder sweep queries open/partial debts with a due_date per user.
create index if not exists debts_user_status_due_idx
  on debts (user_id, status, due_date);
