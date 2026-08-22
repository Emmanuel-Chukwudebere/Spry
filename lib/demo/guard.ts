/**
 * lib/demo/guard.ts — the things that stop a public demo becoming a liability.
 *
 * Two of the three demo routes call a language model, and none of them sit behind a session. That
 * combination is an open, metered, third-party-billed endpoint on a public domain, which is worth
 * exactly as much care as a write endpoint even though it writes nothing.
 *
 *   1. OFF UNLESS TURNED ON. In production the routes 404 unless `DEMO_ENABLED` is set. A demo that
 *      ships enabled by default is a demo that is still enabled six months after the meeting.
 *   2. A PER-CLIENT CEILING. Best-effort, in-memory, per instance. It cannot stop a distributed
 *      abuser and does not claim to; it stops the ordinary case — a loop, a crawler, or a tab left
 *      open — from spending real money, which is the failure that actually happens.
 *
 * The limiter is deliberately not backed by Redis. The app has an Upstash store, but a demo whose
 * rate limiter has a hard dependency on a second service is a demo that breaks in the meeting.
 */

/** Turn the demo on in production. Any non-empty value counts. */
export function demoEnabled(): boolean {
  if (process.env.DEMO_ENABLED) return true
  /* Always on in development: a switch you have to remember to flip locally is a switch that
     wastes the first ten minutes of every session. */
  return process.env.NODE_ENV !== 'production'
}

/** Requests allowed per client per window. Model-calling routes cost real money, so it is tight. */
const LIMIT = 40
const WINDOW_MS = 10 * 60 * 1000
/** Cap on tracked clients, so the map cannot grow without bound on a busy instance. */
const MAX_CLIENTS = 5_000

const hits = new Map<string, { count: number; resetAt: number }>()

export interface RateVerdict {
  ok: boolean
  /** Seconds until the window resets. Only meaningful when `ok` is false. */
  retryAfter: number
}

/**
 * Count one request against a client.
 *
 * Expired entries are swept lazily on write rather than on a timer: there is no scheduler in a
 * serverless function, and a `setInterval` in a module that may be reloaded per request leaks.
 */
export function rateLimit(clientKey: string, now = Date.now()): RateVerdict {
  const existing = hits.get(clientKey)

  if (!existing || existing.resetAt <= now) {
    if (hits.size >= MAX_CLIENTS) sweep(now)
    hits.set(clientKey, { count: 1, resetAt: now + WINDOW_MS })
    return { ok: true, retryAfter: 0 }
  }

  existing.count += 1
  if (existing.count > LIMIT) {
    return { ok: false, retryAfter: Math.max(1, Math.ceil((existing.resetAt - now) / 1000)) }
  }
  return { ok: true, retryAfter: 0 }
}

function sweep(now: number): void {
  for (const [key, entry] of hits) {
    if (entry.resetAt <= now) hits.delete(key)
  }
  /* Still full of live entries after the sweep: drop the oldest half rather than refuse new clients.
     Losing a limiter entry is a client that gets a fresh allowance; refusing to track them is a
     client with no ceiling at all, which is the worse of the two. */
  if (hits.size >= MAX_CLIENTS) {
    const keys = [...hits.keys()].slice(0, Math.floor(MAX_CLIENTS / 2))
    for (const key of keys) hits.delete(key)
  }
}

/**
 * A best-effort client identity from the request headers.
 *
 * `x-forwarded-for` is client-controllable in general; on Vercel the platform overwrites it, which is
 * the deployment this is written for. It is used only for the demo's own ceiling, so a spoofed value
 * costs a limiter bucket and nothing else — it never selects data.
 */
export function clientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  const first = forwarded?.split(',')[0]?.trim()
  return first || request.headers.get('x-real-ip') || 'unknown'
}

/** Today in London, since the persona is a student in the UK. */
export function todayInLondon(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/London',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Test seam: clear the limiter between cases. */
export function __resetRateLimitForTests(): void {
  hits.clear()
}
