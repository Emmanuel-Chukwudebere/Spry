/**
 * lib/db/chat.ts — reads and writes for persisted coach threads.
 *
 * Pairs with migration 0013_chat_threads.sql. Kept separate from `lib/db/queries.ts` because
 * that file is the INGEST/analytics read layer; chat is a different concern with different
 * lifetimes, and merging them would make one 600-line file that nobody can hold.
 *
 * ── WHY SERVER-OWNED HISTORY MATTERS HERE ──
 * `answer()` currently accepts `history` from the CLIENT. Beyond the obvious (history dies on
 * refresh, cannot resume on another device), the important part is that a client-supplied
 * transcript can be FABRICATED — so the model can be told it previously agreed to something it
 * never said. In a money app that is the difference between an assistant and a liability. These
 * functions exist so the caller can stop trusting the client.
 *
 * Every function takes an explicit `userId` and filters on it, even though RLS already scopes
 * the rows. Belt and braces: RLS protects against a compromised session, the explicit filter
 * protects against a service-role client being passed in by mistake, which is the failure that
 * actually happens.
 */
import type { SupabaseClient } from '@supabase/supabase-js'
import type { CoachArtifact } from '@/lib/coach/agent'
import { summarise, type PendingConfirmation } from '@/lib/coach/effects'

/* Structurally typed rather than importing a generated Database type, matching the existing
   query layer's approach — the generated types are not wired up here. */
type ChatSupabaseClient = Pick<SupabaseClient, 'from'>

export type ChatRole = 'user' | 'assistant' | 'tool' | 'system'
export type ChatSource = 'chat' | 'nudge' | 'capture'

export interface ChatThread {
  id: string
  title: string | null
  lastMessageAt: string
  createdAt: string
}

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string | null
  toolCallId: string | null
  toolName: string | null
  artifacts: CoachArtifact[]
  source: ChatSource
  createdAt: string
}

/**
 * One thread, scoped to its owner. Returns null when it does not exist OR belongs to someone
 * else — the caller cannot tell those apart, which is deliberate: a distinguishable "exists but
 * is not yours" is an enumeration oracle over other people's thread ids.
 *
 * The route needs this as an explicit gate. RLS and the `assert_chat_message_owner` trigger both
 * already block a cross-tenant write, but a request carrying someone else's `threadId` would
 * otherwise get as far as running the agent and only fail at the append — spending a model call
 * and returning an answer that lands nowhere.
 */
export async function getThread(
  supabase: ChatSupabaseClient,
  userId: string,
  threadId: string,
): Promise<ChatThread | null> {
  const res = await supabase
    .from('chat_threads')
    .select('id, title, last_message_at, created_at')
    .eq('user_id', userId)
    .eq('id', threadId)
    .maybeSingle()

  if (res.error || !res.data) return null
  const r = res.data
  return {
    id: r.id as string,
    title: (r.title as string | null) ?? null,
    lastMessageAt: r.last_message_at as string,
    createdAt: r.created_at as string,
  }
}

/** Newest first, archived excluded — matches the partial index in the migration. */
export async function listThreads(
  supabase: ChatSupabaseClient,
  userId: string,
  limit = 30,
): Promise<ChatThread[]> {
  const res = await supabase
    .from('chat_threads')
    .select('id, title, last_message_at, created_at')
    .eq('user_id', userId)
    .is('archived_at', null)
    .order('last_message_at', { ascending: false })
    .limit(limit)

  if (res.error || !res.data) return []
  return res.data.map((r) => ({
    id: r.id as string,
    title: (r.title as string | null) ?? null,
    lastMessageAt: r.last_message_at as string,
    createdAt: r.created_at as string,
  }))
}

/**
 * A thread's messages, oldest first — the order the transcript must be replayed in.
 *
 * `tool` rows are INCLUDED by default. Dropping them would mean a resumed thread loses the tool
 * results its answers were based on, and the model would either re-run every tool or restate a
 * number it can no longer see. The latter is the one thing the system prompt forbids, so the
 * default has to be the safe one.
 */
export async function getThreadMessages(
  supabase: ChatSupabaseClient,
  userId: string,
  threadId: string,
  opts: { includeTools?: boolean; limit?: number } = {},
): Promise<ChatMessage[]> {
  const { includeTools = true, limit = 200 } = opts
  let q = supabase
    .from('chat_messages')
    .select('id, role, content, tool_call_id, tool_name, artifacts, source, created_at')
    .eq('user_id', userId)
    .eq('thread_id', threadId)
    .order('created_at', { ascending: true })
    .limit(limit)

  if (!includeTools) q = q.in('role', ['user', 'assistant'])

  const res = await q
  if (res.error || !res.data) return []
  return res.data.map((r) => ({
    id: r.id as string,
    role: r.role as ChatRole,
    content: (r.content as string | null) ?? null,
    toolCallId: (r.tool_call_id as string | null) ?? null,
    toolName: (r.tool_name as string | null) ?? null,
    artifacts: Array.isArray(r.artifacts) ? (r.artifacts as CoachArtifact[]) : [],
    source: (r.source as ChatSource) ?? 'chat',
    createdAt: r.created_at as string,
  }))
}

/**
 * Create a thread. `title` is intentionally omitted at creation — the coach names it from the
 * first exchange, and the ChatTopBar falls back to its own "New conversation" default until
 * then. Asking a user to name a conversation before having it is a chore nobody completes.
 */
export async function createThread(
  supabase: ChatSupabaseClient,
  userId: string,
): Promise<string | null> {
  const res = await supabase
    .from('chat_threads')
    .insert({ user_id: userId })
    .select('id')
    .single()
  if (res.error || !res.data) return null
  return res.data.id as string
}

export async function setThreadTitle(
  supabase: ChatSupabaseClient,
  userId: string,
  threadId: string,
  title: string,
): Promise<boolean> {
  /* Trimmed and capped: a title is a list label, and the coach generating a paragraph would
     break the thread list's layout rather than fail loudly. */
  const clean = title.trim().slice(0, 80)
  if (!clean) return false
  const res = await supabase
    .from('chat_threads')
    .update({ title: clean })
    .eq('user_id', userId)
    .eq('id', threadId)
  return !res.error
}

export interface AppendMessageInput {
  threadId: string
  role: ChatRole
  content?: string | null
  toolCallId?: string | null
  toolName?: string | null
  toolCalls?: unknown
  artifacts?: CoachArtifact[]
  source?: ChatSource
}

/**
 * Append one message. `last_message_at` is bumped by a database trigger, not here — there are
 * three writers (chat, nudges, capture) and any one of them forgetting the bump would silently
 * mis-sort the thread list.
 */
export async function appendMessage(
  supabase: ChatSupabaseClient,
  userId: string,
  input: AppendMessageInput,
): Promise<string | null> {
  const res = await supabase
    .from('chat_messages')
    .insert({
      thread_id: input.threadId,
      user_id: userId,
      role: input.role,
      content: input.content ?? null,
      tool_call_id: input.toolCallId ?? null,
      tool_name: input.toolName ?? null,
      tool_calls: input.toolCalls ?? null,
      /* `null` rather than `[]` when empty: an empty array and "no artifacts" are the same fact,
         and storing one canonical form keeps the column honest to query against. */
      artifacts: input.artifacts && input.artifacts.length ? input.artifacts : null,
      source: input.source ?? 'chat',
    })
    .select('id')
    .single()
  if (res.error || !res.data) return null
  return res.data.id as string
}

/**
 * Deliver a system-authored coach message — a nudge, or the locked-PDF guidance.
 *
 * This is the DELIVERY half that was missing. `processInboundEmail` already built the guidance
 * copy and returned it, but the only caller is a Cloudflare Worker, so the message reached the
 * Worker and died there: the user forwarded a statement and still heard nothing. Producing a
 * value is not delivering it.
 *
 * Appends to the user's MOST RECENT thread rather than starting a new one, because the locked
 * decision is that nudges land in the thread — a new thread per nudge would turn the thread list
 * into a notification log and lose the conversation the user was actually having. A thread is
 * created only when there is none.
 *
 * NEVER THROWS. A nudge that cannot be delivered must not fail the capture that triggered it:
 * the transaction data is already stored and is the valuable part. Returns whether it landed so
 * the caller can log it, and callers are expected to carry on either way.
 */
export async function deliverCoachMessage(
  supabase: ChatSupabaseClient,
  userId: string,
  message: string,
  opts: { source?: ChatSource; artifacts?: CoachArtifact[] } = {},
): Promise<{ delivered: boolean; threadId: string | null; reason?: string }> {
  try {
    const threads = await listThreads(supabase, userId, 1)
    /* Annotated explicitly: inference from the initialiser alone made the reassignment on the
       next line a type error. */
    let threadId: string | null = threads[0]?.id ?? null
    if (threadId === null) threadId = await createThread(supabase, userId)
    if (threadId === null) return { delivered: false, threadId: null, reason: 'no_thread' }

    const id = await appendMessage(supabase, userId, {
      threadId,
      role: 'assistant',
      content: message,
      source: opts.source ?? 'nudge',
      artifacts: opts.artifacts,
    })
    const landedIn: string = threadId
    return id
      ? { delivered: true, threadId: landedIn }
      : { delivered: false, threadId: landedIn, reason: 'insert_failed' }
  } catch (e) {
    /* Most likely cause today: migration 0013 is not applied yet, so the tables do not exist.
       That must degrade to "the nudge did not land", never to a failed ingest. */
    return {
      delivered: false,
      threadId: null,
      reason: e instanceof Error ? e.message.slice(0, 120) : 'unknown',
    }
  }
}

// ---------------------------------------------------------------------------
// Confirmations
// ---------------------------------------------------------------------------

export interface StoredConfirmation extends PendingConfirmation {
  id: string
  /** Carried so a decision can be reported back into the conversation it came from. */
  threadId: string
  state: 'pending' | 'confirmed' | 'rejected' | 'expired'
  expiresAt: string
}

/**
 * Persist the mutations the agent refused to run, so they survive the app closing.
 *
 * Returns the new rows' IDS, not a count. The client needs an id to confirm against — a count
 * would mean the client had to re-fetch to find out what it was just told about, and any id it
 * invented would be rejected. Empty array on failure, so the caller can report "held but not
 * persisted" instead of pretending the confirmation is durable.
 */
export async function recordConfirmations(
  supabase: ChatSupabaseClient,
  userId: string,
  threadId: string,
  messageId: string | null,
  pending: readonly PendingConfirmation[],
): Promise<string[]> {
  if (!pending.length) return []
  const res = await supabase
    .from('chat_confirmations')
    .insert(
      pending.map((p) => ({
        thread_id: threadId,
        message_id: messageId,
        user_id: userId,
        tool_name: p.toolName,
        args: p.args,
      })),
    )
    .select('id')
  if (res.error || !res.data) return []
  return res.data.map((r) => r.id as string)
}

/**
 * Pending confirmations for a thread, with expiry applied IN THE READ.
 *
 * A row's `state` stays `'pending'` in the database past `expires_at` — there is no sweeper job,
 * and adding one to keep a column cosmetically accurate would be machinery for nothing. The
 * reader is the only thing that cares, so the reader decides: anything past its expiry is
 * reported as `'expired'` and can never be confirmed by a stray tap on a stale screen.
 */
export async function getPendingConfirmations(
  supabase: ChatSupabaseClient,
  userId: string,
  threadId: string,
  nowIso: string,
): Promise<StoredConfirmation[]> {
  const res = await supabase
    .from('chat_confirmations')
    .select('id, thread_id, tool_name, args, state, expires_at')
    .eq('user_id', userId)
    .eq('thread_id', threadId)
    .eq('state', 'pending')
    .order('created_at', { ascending: false })

  if (res.error || !res.data) return []
  return res.data.map((r) => toStoredConfirmation(r, nowIso))
}

/**
 * One confirmation by id, scoped to its owner. `null` when it does not exist or is not theirs.
 *
 * The confirm endpoint reads the mutation from HERE and never from the request body. That is the
 * point of storing `tool_name` and `args` whole: if the payload came from the client, a
 * confirmation dialog could show one action and apply another, and the user's agreement would be
 * attached to something they never saw.
 */
export async function getConfirmation(
  supabase: ChatSupabaseClient,
  userId: string,
  confirmationId: string,
  nowIso: string,
): Promise<StoredConfirmation | null> {
  const res = await supabase
    .from('chat_confirmations')
    .select('id, thread_id, tool_name, args, state, expires_at')
    .eq('user_id', userId)
    .eq('id', confirmationId)
    .maybeSingle()

  if (res.error || !res.data) return null
  return toStoredConfirmation(res.data, nowIso)
}

/**
 * Shared row → StoredConfirmation mapping, so the single read and the list read cannot disagree
 * about expiry or about where the summary comes from.
 *
 * `summary` is RE-DERIVED from the stored tool name and args, never read from a column. There is
 * no column for it on purpose: a summary persisted alongside the args can drift from them, and
 * the drifted version is the one the user would be shown while the args are the ones that would
 * run.
 */
function toStoredConfirmation(
  row: Record<string, unknown>,
  nowIso: string,
): StoredConfirmation {
  const expiresAt = row.expires_at as string
  const stateRaw = (row.state as StoredConfirmation['state']) ?? 'pending'
  /* Expiry is applied on READ (see getPendingConfirmations) — but only to rows that are still
     pending. A row already confirmed or rejected keeps its decided state forever; overwriting it
     with 'expired' would erase the fact that somebody decided. */
  const state = stateRaw === 'pending' && expiresAt <= nowIso ? 'expired' : stateRaw
  const toolName = row.tool_name as string
  const args = (row.args ?? {}) as Record<string, unknown>
  return {
    id: row.id as string,
    threadId: row.thread_id as string,
    toolName,
    args,
    summary: summarise(toolName, args),
    state,
    expiresAt,
  }
}

/**
 * Attach the tool's result to an already-confirmed row.
 *
 * Separate from `decideConfirmation` because the confirm endpoint CLAIMS the row before running
 * the tool, not after — see lib/coach/confirm.ts for why at-most-once beats at-least-once when
 * the side effect is somebody's money. Best-effort: losing the result costs an audit detail,
 * whereas failing here after the tool already ran would tell the caller nothing happened.
 */
export async function setConfirmationResult(
  supabase: ChatSupabaseClient,
  userId: string,
  confirmationId: string,
  result: unknown,
): Promise<boolean> {
  const res = await supabase
    .from('chat_confirmations')
    .update({ result: result ?? null })
    .eq('user_id', userId)
    .eq('id', confirmationId)
  return !res.error
}

/**
 * Settle a confirmation. Returns false when the row was already decided or has expired, so a
 * double-tap or a stale screen cannot apply the same mutation twice — the guard is the `state`
 * filter in the update, which makes it atomic at the database rather than a check-then-write in
 * application code.
 */
export async function decideConfirmation(
  supabase: ChatSupabaseClient,
  userId: string,
  confirmationId: string,
  decision: 'confirmed' | 'rejected',
  nowIso: string,
  result?: unknown,
): Promise<boolean> {
  const res = await supabase
    .from('chat_confirmations')
    .update({
      state: decision,
      decided_at: nowIso,
      result: result ?? null,
    })
    .eq('user_id', userId)
    .eq('id', confirmationId)
    .eq('state', 'pending')
    .gt('expires_at', nowIso)
    .select('id')

  return !res.error && Array.isArray(res.data) && res.data.length === 1
}
