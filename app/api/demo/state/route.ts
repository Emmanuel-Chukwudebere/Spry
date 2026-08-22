/**
 * app/api/demo/state/route.ts — POST /api/demo/state
 *
 * Everything the /demo page renders, computed by the real insight services against the seeded
 * fixture plus whatever the browser has captured so far.
 *
 * POST rather than GET because the request CARRIES state: the demo has no database, so the captures
 * live in the browser and travel with each call. A GET with the ledger in the query string would be
 * the same thing with a length limit and a caching hazard.
 *
 * Node runtime: reads server-only env (the FX provider URL) and the money engine uses BigInt paths
 * that have no business on an edge budget.
 */
export const runtime = 'nodejs'

import { buildLedger, parseCaptured, parseHome } from '@/lib/demo/store'
import { demoState } from '@/lib/demo/service'
import { getLiveFx } from '@/lib/demo/fx'
import { clientKey, demoEnabled, rateLimit, todayInLondon } from '@/lib/demo/guard'

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

export async function POST(request: Request): Promise<Response> {
  /* 404, not 403: an endpoint that is switched off should be indistinguishable from one that was
     never deployed. */
  if (!demoEnabled()) return json(404, { error: 'not_found' })

  const rl = rateLimit(clientKey(request))
  if (!rl.ok) {
    return json(429, { error: 'rate_limited' }, { 'retry-after': String(rl.retryAfter) })
  }

  let body: unknown = {}
  try {
    body = await request.json()
  } catch {
    /* An empty or unparseable body is the FIRST load, which has nothing captured yet. Defaulting is
       right here; there is no user intent to misread. */
  }

  const b = (body ?? {}) as Record<string, unknown>
  const home = parseHome(b.home)
  const today = todayInLondon()
  const captured = parseCaptured(b.captured)

  /* The live rate is fetched here, not in the client: the provider is keyless and a browser call
     would put the demo's traffic on the visitor's IP and expose the URL. Failure returns null and the
     page says FX is unavailable. */
  const live = await getLiveFx()

  const ledger = buildLedger(home, today, captured, live?.rates ?? [])
  const state = await demoState(ledger, today, live)

  return json(200, {
    state,
    samples: ledger.dataset.samples,
    /* Echoed back so the client can reconcile: rows it sent that failed validation are silently
       dropped by `parseCaptured`, and a client holding rows the server rejected would drift. */
    captured,
  })
}
