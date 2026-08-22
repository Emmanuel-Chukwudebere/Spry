/**
 * lib/coach/confirm.ts — POST /api/coach/confirm route logic.
 *
 * The other half of the write seam. `lib/coach/effects.ts` decides that a mutation the model
 * asked for must NOT run unattended, and `answer()` turns it into a pending confirmation instead
 * of a side effect. Without this endpoint that decision was a dead end: the write was refused and
 * there was no way for the user to ever allow it. A guard with no gate is just a broken feature.
 *
 * FLOW:
 *   1. getUser() gate                      → 401.
 *   2. parse { confirmationId, decision }   → 400.
 *   3. load the STORED confirmation          → 404 when it is not this user's.
 *   4. reject  → mark rejected, tell the thread, done.
 *      confirm → CLAIM the row, then run the tool, then attach the result.
 *   5. 200 { state, summary, result? }.
 *
 * ── THE PAYLOAD COMES FROM THE DATABASE, NEVER THE REQUEST ───────────────────
 * The body carries an id and a yes/no. It does NOT carry the tool name or the arguments — those
 * are read back from `chat_confirmations`, where they were written at the moment the user was
 * shown them. If the client supplied them, a confirmation dialog could display one action and
 * apply another, and the user's agreement would be attached to something they never saw.
 *
 * ── CLAIM BEFORE RUNNING, NOT AFTER ──────────────────────────────────────────
 * `decideConfirmation` is atomic: its `state = 'pending'` filter means exactly one caller can
 * win. We take that win BEFORE executing the tool, so a double-tap, a retried request, or two
 * devices deciding at once can never apply the same mutation twice.
 *
 * The cost is real and worth naming: if the process dies between the claim and the tool call, the
 * row reads 'confirmed' with no result and the mutation never happened. That is a visible,
 * repairable inconsistency. The alternative ordering — run, then claim — risks charging someone's
 * ledger twice, which is neither visible nor repairable. At-most-once is the right side to fail on
 * when the side effect is somebody's money.
 */

import type { QuerySupabaseClient } from '@/lib/db/queries'
import { runTool as defaultRunTool, type ToolContext } from './tools'
import { isUnattended } from './effects'
import {
  appendMessage as defaultAppendMessage,
  decideConfirmation as defaultDecideConfirmation,
  getConfirmation as defaultGetConfirmation,
  setConfirmationResult as defaultSetConfirmationResult,
} from '@/lib/db/chat'
import type { CoachSupabaseClient } from './http'

// ---------------------------------------------------------------------------
// Deps
// ---------------------------------------------------------------------------

export interface ConfirmStore {
  getConfirmation: typeof defaultGetConfirmation
  decideConfirmation: typeof defaultDecideConfirmation
  setConfirmationResult: typeof defaultSetConfirmationResult
  appendMessage: typeof defaultAppendMessage
}

export const defaultConfirmStore: ConfirmStore = {
  getConfirmation: defaultGetConfirmation,
  decideConfirmation: defaultDecideConfirmation,
  setConfirmationResult: defaultSetConfirmationResult,
  appendMessage: defaultAppendMessage,
}

export interface ConfirmDeps {
  createClient?: () => Promise<CoachSupabaseClient>
  store?: Partial<ConfirmStore>
  /**
   * The tool dispatcher. Injectable so the write path is TESTABLE before a write tool exists:
   * every registered tool today is read-only, so without this seam the only reachable outcome
   * would be `unknown_tool` and the interesting behaviour — claim once, execute once, record the
   * result — would go unproven until the first real mutation shipped.
   */
  runTool?: typeof defaultRunTool
  /** Treated as read-only-check seam alongside runTool, for the same reason. */
  isUnattended?: typeof isUnattended
  now?: () => Date
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

async function loadRealCreateClient(): Promise<CoachSupabaseClient> {
  const mod = await import('@/lib/supabase/server')
  return (await mod.createClient()) as unknown as CoachSupabaseClient
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

interface ParsedConfirm {
  confirmationId: string
  decision: 'confirmed' | 'rejected'
}

class BadRequest extends Error {}

function parseBody(body: unknown): ParsedConfirm {
  if (!body || typeof body !== 'object') {
    throw new BadRequest('Request body must be a JSON object.')
  }
  const b = body as Record<string, unknown>
  if (typeof b.confirmationId !== 'string' || !UUID_RE.test(b.confirmationId)) {
    throw new BadRequest('A valid "confirmationId" is required.')
  }
  /* Only two words are accepted, and neither is a default. An unrecognised decision is a 400
     rather than a silent "rejected": guessing at consent is exactly what this endpoint exists to
     stop, and guessing the safe direction is still guessing. */
  if (b.decision !== 'confirm' && b.decision !== 'reject') {
    throw new BadRequest('"decision" must be "confirm" or "reject".')
  }
  return {
    confirmationId: b.confirmationId,
    decision: b.decision === 'confirm' ? 'confirmed' : 'rejected',
  }
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function handleConfirm(
  request: Request,
  deps: ConfirmDeps = {},
): Promise<Response> {
  const createClient = deps.createClient ?? loadRealCreateClient
  const store: ConfirmStore = { ...defaultConfirmStore, ...deps.store }
  const runTool = deps.runTool ?? defaultRunTool
  const readOnly = deps.isUnattended ?? isUnattended
  const now = (deps.now ?? (() => new Date()))()
  const nowIso = now.toISOString()

  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) return json(401, { error: 'unauthorized' })

  let parsed: ParsedConfirm
  try {
    let body: unknown
    try {
      body = await request.json()
    } catch {
      return json(400, { error: 'bad_request', message: 'Request body must be valid JSON.' })
    }
    parsed = parseBody(body)
  } catch (err) {
    const message = err instanceof BadRequest ? err.message : 'Could not read the request body.'
    return json(400, { error: 'bad_request', message })
  }

  const dbClient = supabase as unknown as Parameters<typeof defaultGetConfirmation>[0]

  try {
    const confirmation = await store.getConfirmation(
      dbClient,
      user.id,
      parsed.confirmationId,
      nowIso,
    )
    /* Not-found and not-yours are the same response. Distinguishing them would turn this endpoint
       into an oracle for whether a given id exists in someone else's thread. */
    if (!confirmation) return json(404, { error: 'not_found' })

    if (confirmation.state !== 'pending') {
      /* 409, not 400: the request was well-formed and the caller is allowed to make it — the row
         simply is not available to decide any more. An expired row reports as expired so the UI
         can say "this one timed out, ask again" rather than "something went wrong". */
      return json(409, {
        error: 'already_decided',
        state: confirmation.state,
        summary: confirmation.summary,
      })
    }

    // --- Reject: settle the row, say so in the thread, run nothing. ---
    if (parsed.decision === 'rejected') {
      const settled = await store.decideConfirmation(
        dbClient,
        user.id,
        confirmation.id,
        'rejected',
        nowIso,
      )
      if (!settled) return json(409, { error: 'already_decided', state: 'unknown' })
      await note(store, dbClient, user.id, confirmation.threadId, `Left it alone — ${lower(confirmation.summary)}`)
      return json(200, { state: 'rejected', summary: confirmation.summary })
    }

    /* --- Confirm. Refuse to run something read-only through this path. ---
       A read tool never becomes a confirmation, so a pending row naming one means the tool's
       classification changed after the row was written. Executing it would be harmless today and
       wrong in principle: this endpoint applies mutations the user agreed to, and a row whose
       meaning has shifted underneath it is not something they agreed to. */
    if (readOnly(confirmation.toolName)) {
      await store.decideConfirmation(dbClient, user.id, confirmation.id, 'rejected', nowIso)
      return json(409, {
        error: 'not_confirmable',
        message: 'That action no longer needs confirming. Please ask again.',
      })
    }

    // CLAIM FIRST — see the header. Losing the race means somebody else already decided.
    const claimed = await store.decideConfirmation(
      dbClient,
      user.id,
      confirmation.id,
      'confirmed',
      nowIso,
    )
    if (!claimed) return json(409, { error: 'already_decided', state: 'unknown' })

    // runTool never throws; a failure comes back as a structured error object.
    const result = await runTool(
      confirmation.toolName,
      confirmation.args,
      {
        supabase: supabase as unknown as QuerySupabaseClient,
        userId: user.id,
        now,
      } satisfies ToolContext,
    )

    await store.setConfirmationResult(dbClient, user.id, confirmation.id, result)
    await note(store, dbClient, user.id, confirmation.threadId, `Done — ${lower(confirmation.summary)}`)

    return json(200, { state: 'confirmed', summary: confirmation.summary, result })
  } catch {
    return json(500, {
      error: 'server_error',
      message: 'Something went wrong applying that. Please try again.',
    })
  }
}

/**
 * Write the outcome into the conversation it came from.
 *
 * The decision has to be visible where it was made: a user who confirms something and sees the
 * thread unchanged has no way to know whether it took. Best-effort — the mutation has already
 * happened by this point, so a failure to narrate it must not turn a successful apply into an
 * error the client will retry.
 */
async function note(
  store: ConfirmStore,
  dbClient: Parameters<typeof defaultAppendMessage>[0],
  userId: string,
  threadId: string,
  content: string,
): Promise<void> {
  try {
    await store.appendMessage(dbClient, userId, {
      threadId,
      role: 'assistant',
      content,
      source: 'chat',
    })
  } catch {
    /* Swallowed deliberately. See above. */
  }
}

/**
 * `summarise()` produces a question ("Log ₦4,000 to Food?"). Reused inside a statement it needs
 * its capital and its question mark dropped, which is cheaper than maintaining a second phrasing
 * of every mutation that could drift from the one the user actually agreed to.
 */
function lower(summary: string): string {
  const withoutQuestion = summary.replace(/\?\s*$/, '')
  return withoutQuestion.charAt(0).toLowerCase() + withoutQuestion.slice(1)
}
