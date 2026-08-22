/**
 * lib/demo/fx.ts — LIVE exchange rates for the demo surface.
 *
 * Reuses `makeFxFetcher` — the same provider and the same whole-units→minor-units conversion the
 * production `fx-refresh` cron sweep uses — rather than a second implementation. A demo that fetches
 * rates a different way from the app is demonstrating something the app does not do.
 *
 * ── WHY NOT A HARDCODED RATE ─────────────────────────────────────────────────
 * A fixed rate makes the page reproducible, which is genuinely useful for a fixture. It also makes
 * the one number on the page that anyone can check against reality wrong, which costs more than
 * reproducibility is worth: a reader who spots a stale rate stops trusting the figures they cannot
 * check. So the rate is live, stamped with the time it was fetched, and attributed to its source.
 *
 * ── WHEN THE PROVIDER IS DOWN ────────────────────────────────────────────────
 * The FX panel reports that it is unavailable. It does NOT fall back to a plausible number.
 * `fxPosition` in the money engine already refuses to convert a currency it has no rate for, for
 * exactly this reason — silently dropping or guessing at foreign money is how a ledger ends up
 * quietly wrong — and this module keeps that promise rather than working around it.
 *
 * The cache is per-process and short. It exists so a page with several panels does not make several
 * identical provider calls, not to survive a restart.
 */

import { makeFxFetcher } from '@/lib/jobs/fx'
import type { FxRate } from '@/lib/money'

/**
 * The pairs the demo needs. One request per BASE covers every quote, so this is a single call.
 *
 * ── WHY GBP IS THE BASE AND THE HOME CURRENCY IS THE QUOTE ───────────────────
 * `fx_rates.rate_cents` is "minor units of quote per one whole unit of base" — two decimal places
 * of the QUOTE. That is fine in one direction and lossy in the other:
 *
 *   GBP → INR  at 109.52   → rate_cents 10952   (four significant figures kept)
 *   INR → GBP  at 0.009131 → rate_cents 1       (a ~10% error, silently)
 *
 * So the FX position on this page is quoted in the student's HOME currency, not in pounds. That is
 * also the more useful direction for the persona and matches how they already think about it — "what
 * did this cost me in rupees" — but the reason it is not optional is the precision, not the framing.
 *
 * Worth knowing beyond the demo: the same rounding applies to the production `fx_rates` table, so a
 * quote currency far weaker than its base is safe while the reverse is not.
 */
const DEMO_PAIRS = [
  { base: 'GBP', quote: 'INR' },
  { base: 'GBP', quote: 'NGN' },
] as const

/** Long enough to collapse one page load's worth of calls; short enough to still be "live". */
const CACHE_TTL_MS = 10 * 60 * 1000

export interface LiveFx {
  rates: FxRate[]
  /** ISO timestamp of the successful fetch these rates came from. */
  fetchedAt: string
  source: string
}

/** Module-level cache. Per-process by design — see the header. */
let cache: LiveFx | null = null
let inFlight: Promise<LiveFx | null> | null = null

export interface FxFetchDeps {
  /** Injected so tests never hit the network. */
  fetchRates?: () => Promise<{ base: string; quote: string; rate_cents: number; source?: string }[]>
  now?: () => Date
}

/**
 * Current rates, or `null` when the provider could not be reached and nothing usable is cached.
 *
 * Concurrent callers share one in-flight request: on a cold cache the demo's state and chat routes
 * can both ask at the same moment, and two identical outbound calls for the same data is the kind of
 * waste that turns into rate-limiting on a keyless endpoint.
 */
export async function getLiveFx(deps: FxFetchDeps = {}): Promise<LiveFx | null> {
  const now = (deps.now ?? (() => new Date()))()

  if (cache && now.getTime() - Date.parse(cache.fetchedAt) < CACHE_TTL_MS) return cache
  if (inFlight) return inFlight

  const fetchRates = deps.fetchRates ?? makeFxFetcher({ pairs: DEMO_PAIRS })

  inFlight = (async (): Promise<LiveFx | null> => {
    try {
      const upserts = await fetchRates()
      const rates: FxRate[] = upserts
        .filter((r) => Number.isInteger(r.rate_cents) && r.rate_cents > 0)
        .map((r) => ({ base: r.base, quote: r.quote, rateCents: r.rate_cents }))

      /* An empty result is a FAILURE, not a successful fetch of nothing. Caching it would mean the
         page reported "no FX data" for the next ten minutes because of one bad response. */
      if (rates.length === 0) return staleOrNull()

      cache = {
        rates,
        fetchedAt: now.toISOString(),
        source: upserts.find((r) => r.source)?.source ?? 'open.er-api.com',
      }
      return cache
    } catch {
      /* Deliberately quiet about the cause and deliberately NOT substituting a number. The caller
         renders "unavailable"; a plausible-looking wrong rate is the worse outcome. */
      return staleOrNull()
    } finally {
      inFlight = null
    }
  })()

  return inFlight
}

/**
 * On a failed refresh, a previously fetched rate is still better than nothing — it is real, and it
 * carries the timestamp that says how old it is, so the page can show its age rather than imply
 * freshness. Only a cold cache reports unavailable.
 */
function staleOrNull(): LiveFx | null {
  return cache
}

/** Only the rates that convert INTO `quote`. The engine supplies the identity rate itself. */
export function ratesForQuote(live: LiveFx | null, quote: string): FxRate[] {
  if (!live) return []
  return live.rates.filter((r) => r.quote === quote)
}

/** Test seam: drop the cache so a test can assert cold-start behaviour. */
export function __resetFxCacheForTests(): void {
  cache = null
  inFlight = null
}
