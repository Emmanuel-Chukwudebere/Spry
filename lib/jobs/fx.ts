/**
 * lib/jobs/fx.ts — R13 FX rate fetcher for the fx-refresh sweep.
 *
 * Fetches current FX rates and returns them in the FxRateUpsert shape the store
 * writes (rate_cents = minor units of QUOTE per ONE WHOLE unit of BASE, matching
 * the money engine's convertCents contract).
 *
 * PROVIDER: kept behind an injectable `fetchImpl` (same pattern as lib/ai the
 * Mistral client) so tests never hit the network and the provider can be swapped
 * without touching the sweep. The default provider is a documented, keyless
 * public rates endpoint; supply FX_RATES_URL to override. The refresh is
 * best-effort reference data (info-only FX, no margin/custody per the plan), so
 * a provider outage simply leaves the last cached rates in place.
 *
 * We fetch the pairs the app actually needs for the "USD earner" view: USD/EUR/
 * GBP → NGN (base → quote NGN). Extend PAIRS as more quote currencies launch.
 */
import type { FxRateUpsert } from './store'

/** (base, quote) pairs to refresh. quote=NGN for the launch market. */
const PAIRS: { base: string; quote: string }[] = [
  { base: 'USD', quote: 'NGN' },
  { base: 'EUR', quote: 'NGN' },
  { base: 'GBP', quote: 'NGN' },
]

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>

/** Shape of the default provider response: { rates: { NGN: 1612.34, ... } } per base. */
interface RatesResponse {
  rates?: Record<string, number>
}

/**
 * Build an FxFetcher. `fetchImpl` defaults to global fetch; `baseUrl` to
 * FX_RATES_URL or a public rates API. Each whole-unit rate (e.g. 1612.34 NGN per
 * USD) is converted to integer minor units of the quote (×100, rounded) so it
 * matches fx_rates.rate_cents.
 *
 * `pairs` overrides the launch-market set. It exists because the provider is
 * queried once per BASE and returns every quote in one response, so asking for a
 * different quote currency costs nothing extra — the caller just has to be able
 * to say which one it wants. The sweep keeps the default; the demo surface asks
 * for GBP.
 */
export function makeFxFetcher(opts: {
  fetchImpl?: FetchLike
  baseUrl?: string
  pairs?: readonly { base: string; quote: string }[]
} = {}): () => Promise<FxRateUpsert[]> {
  const fetchImpl = opts.fetchImpl ?? (globalThis.fetch as FetchLike | undefined)
  /* `||`, not `??`. `FX_RATES_URL=` with nothing after it is a SET variable whose value is the
     empty string, which `??` happily accepts — and the fetch then goes to `/USD`, a relative URL
     that fails with no hint about why. A blank override means "not configured". */
  const baseUrl =
    opts.baseUrl || process.env.FX_RATES_URL || 'https://open.er-api.com/v6/latest'
  const pairs = opts.pairs && opts.pairs.length > 0 ? opts.pairs : PAIRS

  return async function fetchRates(): Promise<FxRateUpsert[]> {
    if (!fetchImpl) throw new Error('makeFxFetcher: no fetch implementation available')

    // Group required quotes per base so we make one request per base currency.
    const basesToQuotes = new Map<string, string[]>()
    for (const { base, quote } of pairs) {
      const list = basesToQuotes.get(base) ?? []
      list.push(quote)
      basesToQuotes.set(base, list)
    }

    const out: FxRateUpsert[] = []
    for (const [base, quotes] of basesToQuotes) {
      const res = await fetchImpl(`${baseUrl}/${base}`)
      if (!res.ok) throw new Error(`fx provider returned ${res.status} for ${base}`)
      const body = (await res.json()) as RatesResponse
      const rates = body.rates ?? {}
      for (const quote of quotes) {
        const whole = rates[quote]
        if (typeof whole !== 'number' || !isFinite(whole) || whole <= 0) continue
        out.push({
          base,
          quote,
          rate_cents: Math.round(whole * 100), // whole quote units → minor units
          source: 'open.er-api.com',
        })
      }
    }
    return out
  }
}
