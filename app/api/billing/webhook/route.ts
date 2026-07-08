/**
 * app/api/billing/webhook/route.ts — R-PRICE Paystack webhook (STUB).
 *
 * DELIBERATE STUB per the plan. It documents the plan-set path so a real
 * Paystack `charge.success` can flip the tier, but does NOT hold card data
 * (Paystack hosts checkout) and does NOT wire a real service-role client.
 *
 * !!! SECURITY REQUIREMENTS before this goes live (all TODO): !!!
 *   1. VERIFY THE SIGNATURE. Paystack signs the raw body with HMAC-SHA512 using
 *      your secret key, sent in the `x-paystack-signature` header. Compute the
 *      HMAC over the RAW request body and constant-time compare. Reject (401)
 *      on mismatch. Read the body as text BEFORE JSON.parse so the bytes match.
 *   2. SERVICE-ROLE WRITE. A webhook has NO user session, so the RLS anon client
 *      CANNOT write profiles (the owner-only policy auth.uid()=id rejects it).
 *      setPlan() must run under the SUPABASE SERVICE ROLE (server-only key), and
 *      ONLY after the signature is verified — otherwise anyone could flip any
 *      user's plan. Map Paystack's customer/metadata → our userId via a trusted,
 *      pre-stored mapping (never trust an unauthenticated body for the user id).
 *   3. IDEMPOTENCY. Paystack retries; dedupe on the event/reference id.
 *
 * This stub parses a charge.success-shaped body, derives the intended plan, and
 * returns 200 ok WITHOUT writing anything — so no unauthenticated caller can
 * change a plan yet. The writer (setPlan in lib/db/queries.ts) exists and is
 * ready to be called once the service-role client + signature check land.
 */
export const runtime = 'nodejs'

import { normalizePlan, type Plan } from '@/lib/billing/entitlements'
// setPlan is the ready-to-wire writer; intentionally NOT called in this stub.
// import { setPlan } from '@/lib/db/queries'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/**
 * Map a Paystack charge payload → our plan/period. Reads the plan name and
 * interval from the charge's `plan`/`metadata`. Falls back to 'free' for an
 * unrecognized plan (fail closed). Pure — no I/O.
 */
export function mapChargeToPlan(body: unknown): {
  plan: Plan
  period: 'monthly' | 'annual' | null
} {
  const b = (body ?? {}) as Record<string, unknown>
  const data = (b.data ?? {}) as Record<string, unknown>
  const meta = (data.metadata ?? {}) as Record<string, unknown>
  const planName =
    (meta.plan as string | undefined) ??
    ((data.plan as Record<string, unknown> | undefined)?.name as string | undefined)
  const intervalRaw =
    (meta.period as string | undefined) ??
    ((data.plan as Record<string, unknown> | undefined)?.interval as string | undefined)
  const period =
    intervalRaw === 'annually' || intervalRaw === 'annual'
      ? 'annual'
      : intervalRaw === 'monthly'
        ? 'monthly'
        : null
  return { plan: normalizePlan(planName), period }
}

export async function POST(request: Request): Promise<Response> {
  // TODO(security #1): read raw body + verify x-paystack-signature (HMAC-SHA512)
  // BEFORE parsing. This stub skips verification and never writes, so it is safe.
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'bad_request', message: 'Body must be JSON.' })
  }

  const event = (body as { event?: string } | null)?.event
  if (event === 'charge.success') {
    // Derive the intended plan (documented path). Intentionally NOT persisted:
    // TODO(security #2/#3): once signature-verified + a service-role client +
    // a trusted user mapping exist, call
    //   setPlan(serviceRoleClient, mappedUserId, plan, period, renewsAt)
    // and dedupe on the event reference.
    void mapChargeToPlan(body)
  }

  // Always ack 2xx so Paystack stops retrying a well-formed event. The stub does
  // NOT change any plan — that requires the verified, service-role path above.
  return json(200, { ok: true, stub: true })
}
