/**
 * app/api/pricing/route.ts — R-PRICE GET /api/pricing
 *
 * Public marketing/pricing data (the 4-tier ladder in geo-currency). NO AUTH
 * required — pricing is public. Currency is resolved from `?country=` if given,
 * else from the authed user's profile country if a session exists, else defaults
 * to USD (the non-NG anchor). Amounts are integer minor units (kobo/cents).
 *
 * Node runtime: may read the profile via the Supabase server client.
 */
export const runtime = 'nodejs'

import { getPricing } from '@/lib/billing/pricing'
import { getProfileCountry, type QuerySupabaseClient } from '@/lib/db/queries'

function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const countryParam = url.searchParams.get('country')

  // Explicit ?country= wins (public, no session needed).
  if (countryParam) {
    return json(200, getPricing(countryParam))
  }

  // Otherwise try the authed user's profile country — but pricing is public, so
  // a missing/unauthenticated session is fine: fall through to the default.
  try {
    const mod = await import('@/lib/supabase/server')
    const supabase = (await mod.createClient()) as unknown as {
      auth: { getUser: () => Promise<{ data: { user: { id: string } | null } }> }
    } & QuerySupabaseClient
    const { data } = await supabase.auth.getUser()
    if (data?.user) {
      const country = await getProfileCountry(supabase)
      return json(200, getPricing(country))
    }
  } catch {
    // No session / no DB — pricing is still public; use the default currency.
  }

  return json(200, getPricing(null))
}
