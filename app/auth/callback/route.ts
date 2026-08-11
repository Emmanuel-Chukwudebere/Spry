/**
 * app/auth/callback/route.ts — the OAuth / email-confirmation landing point.
 *
 * Supabase sends the browser here with a one-time `code`, which we exchange for a
 * session cookie. This is the only place that exchange happens.
 *
 * ── WHAT THE PREVIOUS VERSION GOT WRONG ──────────────────────────────────────
 *   1. It redirected to `/dashboard`, which does not exist — so completing sign-in
 *      landed on a 404.
 *   2. It ignored the exchange's error. A failed exchange still redirected as
 *      though it had worked, leaving the user on an authed route with no session,
 *      where middleware bounces them back to sign-in with no explanation.
 *   3. It trusted `origin` from the request URL and built the redirect from it.
 *
 * (3) is the security one. `origin` here comes from the incoming request, and
 * behind a proxy that is influenced by forwarded headers — so an attacker-shaped
 * request could steer the post-auth redirect. Building the redirect from our own
 * configured URL removes the input entirely.
 */
import { NextResponse } from 'next/server'

import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'

/**
 * Where to land after a successful exchange.
 *
 * `/home` is the app's first tab (see BottomNav). There is deliberately no
 * `/dashboard`: `/` belongs to the marketing site, and the app lives under its own
 * routes.
 */
const AFTER_SIGN_IN = '/home'
const AFTER_FAILURE = '/sign-in'

/**
 * Only relative, single-slash paths are accepted from `?next=`.
 *
 * An open redirect on an auth callback is a phishing primitive: a link that
 * genuinely signs you into Spry and then drops you on a copy of it. `//evil.com`
 * is the case a naive `startsWith('/')` check misses — browsers read it as a
 * protocol-relative absolute URL.
 */
function safeNext(value: string | null): string {
  if (!value) return AFTER_SIGN_IN
  if (!value.startsWith('/') || value.startsWith('//')) return AFTER_SIGN_IN
  return value
}

export async function GET(request: Request): Promise<Response> {
  const url = new URL(request.url)
  const code = url.searchParams.get('code')

  /**
   * Built from our own config, never from the request. Falls back to the request
   * origin only in local dev, where NEXT_PUBLIC_APP_URL may be unset.
   */
  // `www`, not the apex: usespry.xyz answers 308 → www.usespry.xyz, and bouncing an
  // auth redirect through a cross-host 308 risks the session cookie not being
  // carried on the hop.
  const base =
    process.env.NEXT_PUBLIC_APP_URL ??
    (process.env.NODE_ENV === 'production' ? 'https://www.usespry.xyz' : url.origin)

  const redirect = (path: string) => NextResponse.redirect(new URL(path, base))

  // Supabase reports provider-side failures (denied consent, expired link) as
  // query params rather than an HTTP error.
  const providerError =
    url.searchParams.get('error_description') ?? url.searchParams.get('error')
  if (providerError) {
    console.warn('[auth] provider returned an error:', providerError)
    return redirect(`${AFTER_FAILURE}?error=provider`)
  }

  if (!code) {
    return redirect(`${AFTER_FAILURE}?error=missing_code`)
  }

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    // Never echo the provider's message into the URL — it can carry identifiers.
    console.warn('[auth] code exchange failed:', error.message)
    return redirect(`${AFTER_FAILURE}?error=exchange`)
  }

  return redirect(safeNext(url.searchParams.get('next')))
}
