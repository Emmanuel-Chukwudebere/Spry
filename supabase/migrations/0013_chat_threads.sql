-- =============================================================================
-- 0013_chat_threads.sql
-- Persisted coach conversations: threads, messages, and the artifacts/confirmations
-- a message can carry.
-- Apply AFTER 0012_email_capture.sql. FULLY TRANSACTIONAL.
-- =============================================================================
--
-- WHY THIS EXISTS. `answer()` takes `history: CoachHistoryMessage[]` from the
-- CLIENT. That works for one screen and fails at everything else: history dies on
-- refresh, cannot be resumed on another device, and — the part that matters in a
-- money app — the client is free to send a fabricated history, so the model can be
-- told it previously agreed to something it never said. Server-owned history is a
-- correctness and trust requirement, not a convenience.
--
-- WHY THREADS AND NOT ONE FLAT LOG. The locked product decision is that chat is a
-- modal raised from the Composer and that NUDGES LAND IN THE THREAD, with the bell
-- as catch-up. So a thread is the unit a user returns to ("August spending"), and
-- system-authored nudges have to be able to join one. A flat per-user log could not
-- express "this nudge belongs to that conversation".
-- =============================================================================

-- ---------------------------------------------------------------------------
-- chat_threads
-- ---------------------------------------------------------------------------
create table if not exists chat_threads (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,

  -- Human-readable, and DERIVED not asked for: the ChatTopBar shows "August
  -- spending", which the coach titles from the first exchange. Nullable because a
  -- thread exists from the first keystroke, before there is anything to name it
  -- after; the UI falls back to "New conversation" (the component's own default).
  title text,

  -- Ordering key for the thread list. Bumped on every message, so "most recent
  -- conversation" is one indexed read rather than an aggregate over messages.
  last_message_at timestamptz not null default now(),

  -- Soft archive. Users will not want to delete a thread that contains real money
  -- decisions, but they will want it out of the list.
  archived_at timestamptz,

  created_at timestamptz not null default now()
);

alter table chat_threads enable row level security;

create policy "own chat threads"
  on chat_threads for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- The thread list: newest active thread first, per user.
create index if not exists chat_threads_user_recent_idx
  on chat_threads (user_id, last_message_at desc)
  where archived_at is null;

-- ---------------------------------------------------------------------------
-- chat_messages
-- ---------------------------------------------------------------------------
--
-- `role` includes 'tool' because the transcript fed back to the model must be
-- REPLAYABLE. Storing only user+assistant turns would mean a resumed thread loses
-- the tool results the assistant's answer was based on, and the model would either
-- re-run every tool or, worse, restate a number it can no longer see. That is the
-- one thing the system prompt forbids.
create type chat_role as enum ('user', 'assistant', 'tool', 'system');

create table if not exists chat_messages (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads (id) on delete cascade,
  -- Denormalised so RLS is a single-column check and does not need a join on the
  -- hot path. Kept honest by the FK plus the trigger below.
  user_id uuid not null references auth.users (id) on delete cascade,

  role chat_role not null,
  content text,

  -- Tool plumbing, null for ordinary turns. Mirrors the Mistral transcript shape
  -- so a replay needs no translation layer.
  tool_call_id text,
  tool_name text,
  tool_calls jsonb,

  -- ARTIFACTS: rich content the coach produced — a proposal card, a chart, a
  -- transaction list. A THREAD SIBLING, per the locked decision that rich content
  -- is a peer of the messages and not nested inside a bubble, which is why this is
  -- a column on the message rather than markup inside `content`.
  artifacts jsonb,

  -- Was this authored by a nudge rather than typed? Nudges land in the thread, and
  -- the bell shows what was missed, so a message needs to say which it is.
  source text not null default 'chat'
    check (source in ('chat', 'nudge', 'capture')),

  created_at timestamptz not null default now()
);

alter table chat_messages enable row level security;

create policy "own chat messages"
  on chat_messages for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- Reading a thread is always "in order, oldest first".
create index if not exists chat_messages_thread_time_idx
  on chat_messages (thread_id, created_at);

-- ---------------------------------------------------------------------------
-- chat_confirmations
-- ---------------------------------------------------------------------------
--
-- A SEPARATE TABLE, and this is the load-bearing decision in this migration.
--
-- Every coach tool today is read-only. The moment a WRITE tool exists ("log this
-- expense", "record that payment"), an agent that executes it inline is an agent
-- that moves a user's money records on the strength of a model's guess. So the
-- seam is built BEFORE the first write tool, and it fails closed: a write tool
-- produces a row here in state 'pending' and NOTHING is applied until the user
-- confirms. See lib/coach/effects.ts, which refuses to execute an undeclared or
-- write-classified tool.
--
-- Storing it rather than holding it in memory is what makes it honest: a
-- confirmation must survive the user closing the app mid-decision, and an audit of
-- "what did the coach change and who agreed to it" has to be answerable later.
create type chat_confirmation_state as enum ('pending', 'confirmed', 'rejected', 'expired');

create table if not exists chat_confirmations (
  id uuid primary key default gen_random_uuid(),
  thread_id uuid not null references chat_threads (id) on delete cascade,
  message_id uuid references chat_messages (id) on delete set null,
  user_id uuid not null references auth.users (id) on delete cascade,

  -- The proposed mutation, exactly as it will be executed on confirm. Stored whole
  -- so the thing shown to the user and the thing applied are the same object —
  -- re-deriving the payload at confirm time is how a confirmation dialog ends up
  -- agreeing to one action and performing another.
  tool_name text not null,
  args jsonb not null,

  state chat_confirmation_state not null default 'pending',
  -- Set only on 'confirmed'; the result of actually running the tool.
  result jsonb,
  decided_at timestamptz,

  -- Pending confirmations go stale. An expense proposed a week ago should not be
  -- applied by a stray tap; the reader treats past-expiry pending rows as expired.
  expires_at timestamptz not null default now() + interval '24 hours',

  created_at timestamptz not null default now()
);

alter table chat_confirmations enable row level security;

create policy "own chat confirmations"
  on chat_confirmations for all
  to authenticated
  using (auth.uid() = user_id)
  with check (auth.uid() = user_id);

-- The only hot query: "does this thread have anything awaiting me?"
create index if not exists chat_confirmations_pending_idx
  on chat_confirmations (thread_id, created_at desc)
  where state = 'pending';

-- ---------------------------------------------------------------------------
-- Keep last_message_at true, in the database
-- ---------------------------------------------------------------------------
--
-- In a trigger rather than in application code because there are already three
-- writers (chat, nudges, capture) and each one forgetting the bump would silently
-- mis-sort the thread list. A denormalised column is only safe if the database,
-- not the caller, maintains it.
create or replace function bump_chat_thread()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  update chat_threads
     set last_message_at = new.created_at
   where id = new.thread_id
     and last_message_at < new.created_at;
  return new;
end;
$$;

drop trigger if exists chat_messages_bump on chat_messages;
create trigger chat_messages_bump
  after insert on chat_messages
  for each row execute function bump_chat_thread();

-- Guard the denormalised user_id: a message must belong to the same user as its
-- thread. Without this, a caller with a valid session could insert a message
-- carrying their own user_id into someone else's thread — RLS on the message row
-- would pass, because it only ever checks the column the caller supplied.
create or replace function assert_chat_message_owner()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare owner uuid;
begin
  select user_id into owner from chat_threads where id = new.thread_id;
  if owner is null or owner <> new.user_id then
    raise exception 'chat_messages.user_id must match its thread owner';
  end if;
  return new;
end;
$$;

drop trigger if exists chat_messages_owner on chat_messages;
create trigger chat_messages_owner
  before insert on chat_messages
  for each row execute function assert_chat_message_owner();
