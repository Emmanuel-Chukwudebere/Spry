/**
 * lib/jobs/http.ts — R13 cron ROUTE logic (framework-thin, injectable), the
 * SECURITY GATE for the background-job endpoints.
 *
 * Unlike every other route in this backend, cron routes have NO user session —
 * so getUser() cannot gate them. Instead the trigger authenticates with a shared
 * secret:
 *
 *   Authorization: Bearer <CRON_SECRET>
 *
 * Vercel Cron automatically sends this header when a `CRON_SECRET` env var is
 * set (https://vercel.com/docs/cron-jobs/manage-cron-jobs#securing-cron-jobs);
 * an external scheduler can send the same header. The check is:
 *   - FAIL CLOSED: if CRON_SECRET is unset in the environment, EVERY request is
 *     rejected (401). A missing secret must never mean "open to the world".
 *   - CONSTANT-TIME compare (timingSafeEqual over equal-length buffers) so the
 *     secret can't be recovered by timing. Length-mismatch → reject without
 *     comparing (still constant work relative to the real secret).
 *
 * Because these routes run the SERVICE-ROLE sweeps (RLS bypassed), the secret is
 * the ONLY thing standing between an anonymous caller and a cross-tenant job.
 * Treat it as a credential: server-only env var, never NEXT_PUBLIC_.
 *
 * On success the handler runs the injected sweep and returns its summary (200)
 * or a sanitized 500 (never leaking the underlying error text).
 */
import { timingSafeEqual } from 'node:crypto'
import type { SweepSummary } from './sweep'

export interface CronDeps {
  /** The expected secret; defaults to process.env.CRON_SECRET. */
  cronSecret?: string | undefined
  /** The sweep to run once authorized. Receives nothing; closes over its own deps. */
  runJob: () => Promise<SweepSummary>
}

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** Extract the bearer token from an Authorization header (or null). */
function bearer(request: Request): string | null {
  const header = request.headers.get('authorization') ?? request.headers.get('Authorization')
  if (!header) return null
  const m = /^Bearer\s+(.+)$/i.exec(header.trim())
  return m ? m[1] : null
}

/**
 * Constant-time secret check. Returns true ONLY when `secret` is a non-empty
 * configured value AND `provided` matches it. Unset secret → false (fail closed).
 */
export function authorizeCron(provided: string | null, secret: string | undefined): boolean {
  if (!secret) return false // fail closed: no secret configured → never authorize
  if (provided === null) return false
  const a = Buffer.from(provided)
  const b = Buffer.from(secret)
  // timingSafeEqual throws on length mismatch — guard first (a length check does
  // not leak the secret's bytes, only its length, which is not the sensitive part).
  if (a.length !== b.length) return false
  return timingSafeEqual(a, b)
}

/**
 * Run a cron job endpoint: authorize via bearer secret, then run the sweep.
 *   401 unauthorized  — bad/missing bearer, or CRON_SECRET unset.
 *   200 { ok, summary } — sweep ran (summary carries processed/failed counts).
 *   500 server_error  — the sweep itself threw (sanitized; Cron retries).
 */
export async function handleCronJob(request: Request, deps: CronDeps): Promise<Response> {
  const secret = deps.cronSecret ?? process.env.CRON_SECRET
  if (!authorizeCron(bearer(request), secret)) {
    return json(401, { error: 'unauthorized' })
  }
  try {
    const summary = await deps.runJob()
    return json(200, { ok: true, summary })
  } catch {
    return json(500, { error: 'server_error', message: 'Job failed. It will be retried.' })
  }
}
