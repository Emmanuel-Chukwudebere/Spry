import type { NextRequest } from 'next/server'

import { updateSession } from '@/lib/supabase/middleware'

export async function middleware(request: NextRequest) {
  return updateSession(request)
}

/**
 * Everything except static assets and the files the browser fetches on its own.
 *
 * The exclusions are not cosmetic:
 *   • `sw.js` — the service worker is requested by the browser with no cookies. If
 *     middleware saw it, the "not public → redirect to /sign-in" rule would serve
 *     an HTML redirect where a JS file is expected, and registration would fail
 *     with a MIME-type error. That silently breaks installability.
 *   • `manifest.webmanifest` — same problem, same consequence.
 *   • `icons/` and `brand/` — public art. Running an auth check on every icon
 *     request costs a token validation per file for no benefit.
 *   • `api/` — API routes do their own auth and answer JSON; a redirect would
 *     corrupt the response.
 *   • `_next/static`, `_next/image`, `favicon.ico`, `icon.svg`, `apple-icon.png`,
 *     `opengraph-image` — build output and metadata routes.
 */
export const config = {
  matcher: [
    '/((?!_next/static|_next/image|api/|icons/|brand/|sw\\.js|manifest\\.webmanifest|favicon\\.ico|icon\\.svg|apple-icon\\.png|opengraph-image).*)',
  ],
}
