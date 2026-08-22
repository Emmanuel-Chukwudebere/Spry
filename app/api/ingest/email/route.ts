/**
 * app/api/ingest/email/route.ts — POST /api/ingest/email
 *
 * Receives a parsed inbound message from the Cloudflare Email Worker
 * (`workers/email-inbound`) and runs it through the capture pipeline.
 *
 * ── THIS ROUTE IS UNAUTHENTICATED BY SESSION ─────────────────────────────────
 * Unlike the other ingest routes, there is no user cookie here — the request comes
 * from a Worker acting on behalf of someone who sent an email. So the route
 * authenticates the WORKER with a shared secret, and the USER is resolved from the
 * recipient alias inside `handleInboundEmail`.
 *
 * Without the secret this would be an open write endpoint: anyone could POST a
 * payload naming any alias. The secret is what makes the alias's own secrecy the
 * only thing standing between a stranger and someone's ledger — and even then, an
 * unrecognised SENDER is held for review rather than trusted.
 *
 * Node runtime: reads server-only env and uses the service-role client.
 */
export const runtime = 'nodejs'

import { handleInboundEmail } from '@/lib/ingest/email'
import { makeEmailStore, serviceClient } from '@/lib/ingest/email-store'
import { deliverCoachMessage } from '@/lib/db/chat'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/**
 * Constant-time comparison.
 *
 * `a === b` on secrets leaks their length and their matching prefix through timing.
 * That is a marginal risk over the public internet, but this is the only thing
 * guarding a write endpoint and the fix is three lines.
 */
function secretMatches(provided: string | null, expected: string): boolean {
  if (!provided || provided.length !== expected.length) return false
  let diff = 0
  for (let i = 0; i < expected.length; i++) {
    diff |= provided.charCodeAt(i) ^ expected.charCodeAt(i)
  }
  return diff === 0
}

export async function POST(request: Request): Promise<Response> {
  const expected = process.env.INBOUND_SECRET
  if (!expected) {
    // Fail CLOSED. A missing secret must never mean "allow everyone" — that would
    // turn a misconfigured deploy into an open write endpoint.
    console.error('[ingest/email] INBOUND_SECRET is not set; refusing all requests')
    return json(503, { error: 'not_configured' })
  }

  if (!secretMatches(request.headers.get('x-spry-inbound-secret'), expected)) {
    return json(401, { error: 'unauthorized' })
  }

  const supabase = serviceClient()
  if (!supabase) return json(503, { error: 'not_configured' })

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return json(400, { error: 'invalid_payload' })
  }

  const result = await handleInboundEmail(payload, { store: makeEmailStore(supabase) })

  if (!result.ok) {
    /**
     * Status mapping matters to the Worker, which retries 5xx and gives up on 4xx.
     * An unknown alias or a blocked sender is a settled decision — retrying it
     * would just replay the same rejection.
     */
    const status =
      result.error === 'server_error'
        ? 500
        : result.error === 'invalid_payload'
          ? 400
          : 404
    return json(status, { error: result.error })
  }

  /**
   * A LOCKED STATEMENT MUST REACH THE USER, not just the Worker.
   *
   * `handleInboundEmail` detects the encrypted attachment and returns `guidance` with the copy —
   * but the only caller of this route is a Cloudflare Worker, so returning it in the JSON told
   * nobody. The user forwarded a statement and heard nothing, which is the "declines silently"
   * defect. Detection was never the gap; delivery was.
   *
   * Delivered into the coach thread, because that is where nudges land (the bell is the catch-up
   * list). Deliberately AFTER the success check and deliberately non-fatal: the capture is
   * already stored, and a nudge that cannot be written must never turn a successful ingest into
   * a 5xx that the Worker then retries — which would re-deliver the same message on every retry.
   */
  if (result.outcome === 'locked') {
    const delivery = await deliverCoachMessage(supabase, result.userId, result.guidance.message, {
      source: 'nudge',
    })
    if (!delivery.delivered) {
      // Visible in logs, invisible to the Worker. Most likely: migration 0013 not yet applied.
      console.error('[ingest/email] locked-PDF guidance not delivered:', delivery.reason)
    }
    return json(200, { ...result, guidanceDelivered: delivery.delivered })
  }

  return json(200, result)
}
