import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/**
 * lib/supabase/middleware.ts — session refresh + route protection.
 *
 * Runs on every non-static request. Two jobs:
 *   1. Refresh the Supabase session cookie. Access tokens are short-lived, so
 *      without this every Server Component would see an expired session and the
 *      user would appear signed out after an hour.
 *   2. Keep signed-out visitors out of the app, and signed-in ones out of the
 *      auth pages.
 *
 * ── WHAT THE PREVIOUS VERSION GOT WRONG ──────────────────────────────────────
 * It guarded `/dashboard`, `/transactions` and `/categories` and redirected to
 * `/login`. None of those four routes exist. So it protected nothing, and its one
 * escape hatch pointed at a 404.
 *
 * Worse, the check was an ALLOWLIST of protected prefixes — every new app route
 * would have been public until someone remembered to add it here. That is the
 * wrong default for a money app. This version inverts it: everything is protected
 * unless it appears in `PUBLIC_ROUTES`, so forgetting to update this file makes a
 * route inaccessible (a visible bug) rather than unprotected (a silent breach).
 *
 * NOTE ON DEFENCE IN DEPTH: middleware is a redirect, not a security boundary. The
 * real boundary is Row-Level Security — every table has an `auth.uid() = user_id`
 * policy, so Postgres itself refuses another user's rows even if a route leaked.
 * Middleware exists for UX, so people are not shown an empty shell they cannot
 * populate.
 */

/**
 * Routes reachable without a session.
 *
 * `/` is the marketing site and must stay public. Exact matches only, except for
 * the prefixes below, so `/homework` can never be mistaken for `/home`.
 */
const PUBLIC_EXACT = new Set([
  '/',
  '/sign-in',
  '/sign-up',
  '/check-email',
  '/auth-error',
  /**
   * The unlisted demo surface.
   *
   * PUBLIC and UNLISTED are different properties, and this route needs both. It has to be public in
   * the auth sense because the whole point is sending it to someone who has no account — without
   * this entry the deny-by-default rule above redirects them to `/sign-in`, which is not a page that
   * exists yet, so the link would simply be broken for its only audience.
   *
   * It stays unlisted by not being linked from anywhere, and by carrying `noindex` in its own
   * metadata rather than a `Disallow` line in robots.txt — which would publish the path to anyone who
   * reads the file. Its two model-calling API routes carry their own guard (lib/demo/guard.ts);
   * being reachable is not the same as being unprotected.
   */
  '/quid-demo',
])

/** Public prefixes: the auth callback, and the DS proof sheet. */
const PUBLIC_PREFIXES = ['/auth/', '/ds']

/** Where an unauthenticated visitor is sent, and where a signed-in one is sent. */
const SIGN_IN = '/sign-in'
const APP_HOME = '/home'

function isPublic(pathname: string): boolean {
  if (PUBLIC_EXACT.has(pathname)) return true
  return PUBLIC_PREFIXES.some((p) => pathname === p || pathname.startsWith(p))
}

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          toSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          )
        },
      },
    },
  )

  /**
   * `getUser()`, not `getSession()`. getSession reads the cookie and trusts it;
   * getUser validates the token with the auth server. On a protection decision the
   * difference matters — a forged or stale cookie must not pass.
   */
  const {
    data: { user },
  } = await supabase.auth.getUser()

  const { pathname } = request.nextUrl

  // Signed out, heading somewhere private → sign-in, remembering where they meant
  // to go so the callback can return them there.
  if (!user && !isPublic(pathname)) {
    const url = request.nextUrl.clone()
    url.pathname = SIGN_IN
    url.search = ''
    // Only the path, never a full URL — see `safeNext` in the auth callback.
    url.searchParams.set('next', pathname)
    return NextResponse.redirect(url)
  }

  // Signed in, sitting on an auth page → into the app. Without this, a returning
  // user who taps a stale sign-in link is asked to sign in while already signed in.
  if (user && (pathname === SIGN_IN || pathname === '/sign-up')) {
    const url = request.nextUrl.clone()
    url.pathname = APP_HOME
    url.search = ''
    return NextResponse.redirect(url)
  }

  return response
}
