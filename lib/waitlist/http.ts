/**
 * lib/waitlist/http.ts — route logic for POST /api/waitlist.
 *
 * Split from the route file so it is testable without a server: the deps
 * factory and the rate limiter are injected.
 *
 * Responses:
 *   200 { ok, alreadySubscribed }        — on the list.
 *   400 { error: 'invalid_email', … }    — bad address.
 *   429 { error: 'rate_limited', … }     — too many signups from one IP.
 *   503 { error: 'not_configured', … }   — Resend env missing (preview deploys).
 *   502 { error: 'provider_error', … }   — Resend rejected the call.
 *
 * The endpoint is PUBLIC and unauthenticated, which makes it the one route an
 * abuser can hit freely. Hence the per-IP limiter below.
 */

import { joinWaitlist, type WaitlistDeps } from '@/lib/waitlist/service'
import { waitlistDepsFromEnv } from '@/lib/waitlist/resend'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** Verdict from the abuse limiter. */
export type SignupRateLimit = (key: string) => { ok: boolean; retryAfter?: number }

export interface WaitlistRouteDeps {
  /** Resolves the Resend-backed deps. null ⇒ answer 503. */
  getDeps?: () => WaitlistDeps | null
  /** Per-IP abuse limiter. Defaults to the in-memory one below. */
  rateLimit?: SignupRateLimit
}

// ---------------------------------------------------------------------------
// Per-IP limiter
// ---------------------------------------------------------------------------

const WINDOW_MS = 60 * 60 * 1000 // 1 hour
const MAX_PER_WINDOW = 5

/**
 * In-memory sliding window, keyed by IP.
 *
 * Deliberately simple: this is a coming-soon form, and the cost of an abuser
 * getting 5 signups per serverless instance per hour is a handful of junk
 * contacts — not worth a Redis dependency. If the waitlist ever needs real
 * protection, swap this for the Upstash store the cron routes already use.
 */
const hits = new Map<string, number[]>()

export function inMemoryRateLimit(key: string): { ok: boolean; retryAfter?: number } {
  const now = Date.now()
  const cutoff = now - WINDOW_MS
  const recent = (hits.get(key) ?? []).filter((at) => at > cutoff)

  if (recent.length >= MAX_PER_WINDOW) {
    const retryAfter = Math.ceil((recent[0] + WINDOW_MS - now) / 1000)
    hits.set(key, recent)
    return { ok: false, retryAfter: Math.max(1, retryAfter) }
  }

  recent.push(now)
  hits.set(key, recent)

  // Opportunistic cleanup so the map can't grow without bound across a long-
  // lived instance.
  if (hits.size > 5_000) {
    for (const [k, timestamps] of hits) {
      if (timestamps.every((at) => at <= cutoff)) hits.delete(k)
    }
  }

  return { ok: true }
}

/** Best-effort client IP from the proxy headers Vercel sets. */
function clientIp(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  if (forwarded) return forwarded.split(',')[0].trim()
  return request.headers.get('x-real-ip') ?? 'unknown'
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function handleWaitlistSignup(
  request: Request,
  routeDeps: WaitlistRouteDeps = {},
): Promise<Response> {
  const { getDeps = waitlistDepsFromEnv, rateLimit = inMemoryRateLimit } =
    routeDeps

  // --- Abuse gate (public endpoint). ---
  const limit = rateLimit(clientIp(request))
  if (!limit.ok) {
    return json(429, {
      error: 'rate_limited',
      message: "That's a lot of signups from your network — try again in a bit.",
      ...(limit.retryAfter !== undefined ? { retryAfter: limit.retryAfter } : {}),
    })
  }

  // --- Body. ---
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, {
      error: 'invalid_email',
      message: "That email doesn't look right — mind checking it?",
    })
  }
  const { email } = (body ?? {}) as { email?: unknown }

  /**
   * Config. A deploy missing the Resend env answers 503 rather than 500.
   *
   * The copy deliberately does NOT say "the waitlist is not available" — that
   * tells the user their address was rejected and invites them to give up, when
   * in truth the form is fine and the deploy is misconfigured. It reads as our
   * fault (it is), and it asks them to come back.
   */
  const deps = getDeps()
  if (!deps) {
    return json(503, {
      error: 'not_configured',
      message: "Something's off on our end, not yours. Please try again shortly.",
    })
  }

  const result = await joinWaitlist(email, deps)

  if (!result.ok) {
    if (result.error === 'invalid_email') {
      return json(400, {
        error: 'invalid_email',
        message: "That email doesn't look right — mind checking it?",
      })
    }
    return json(502, {
      error: 'provider_error',
      message: "Couldn't add you just now — mind trying again?",
    })
  }

  return json(200, {
    ok: true,
    alreadySubscribed: result.alreadySubscribed,
  })
}
