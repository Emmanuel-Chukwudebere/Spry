/**
 * app/quid-demo/page.tsx — an UNLISTED demo surface.
 *
 * ── HOW THIS STAYS UNLISTED ──────────────────────────────────────────────────
 * Nothing links to it. It is not in the nav, not in the sitemap, and deliberately NOT in
 * `robots.txt` — a `Disallow: /quid-demo` line would publish the exact path to anybody who reads the
 * file, which is the opposite of the requirement. Instead the page carries `noindex, nofollow,
 * noarchive` in its own metadata, so a crawler that reaches it by any route drops it.
 *
 * That is obscurity, not access control, and it is the right level for this: the page contains an
 * invented persona and no real data. The two model-calling routes behind it are what actually needs a
 * guard, and they have one — see lib/demo/guard.ts.
 *
 * ── WHY THE FIRST RENDER HAPPENS HERE ────────────────────────────────────────
 * The client used to fetch its own state on mount, which meant a visitor's first sight of the page
 * was skeletons — a bad first impression for a page whose whole job is a first impression. Computing
 * it here calls `demoState` DIRECTLY rather than over HTTP, so the initial paint costs one fixture
 * build instead of a network round trip, and `/api/demo/state` is left for the one case that needs
 * it: switching persona after load.
 *
 * `force-dynamic` because the exchange rate is live. Prerendering this at build time would ship
 * whatever the rate was the day it was deployed, stamped with a timestamp claiming it was fetched
 * just now — a wrong number wearing a badge that says it is right.
 */
import type { Metadata } from 'next'
import { notFound } from 'next/navigation'

import { demoState } from '@/lib/demo/service'
import { getLiveFx } from '@/lib/demo/fx'
import { demoEnabled, todayInLondon } from '@/lib/demo/guard'
import { buildLedger } from '@/lib/demo/store'
import { DEFAULT_HOME } from '@/lib/demo/dataset'
import { QuidDemo } from './quid-demo-client'

export const dynamic = 'force-dynamic'

export const metadata: Metadata = {
  title: 'Spry — capture and intelligence layer',
  description: 'A working demonstration of the Spry capture, intelligence, and assistant layers.',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    googleBot: { index: false, follow: false, noimageindex: true },
  },
}

export default async function Page() {
  /* 404, not 403: a page that is switched off should be indistinguishable from one that was never
     deployed. Same policy as the API routes behind it. */
  if (!demoEnabled()) notFound()

  const today = todayInLondon()
  const live = await getLiveFx()
  const ledger = buildLedger(DEFAULT_HOME, today, [], live?.rates ?? [])
  const state = await demoState(ledger, today, live)

  return <QuidDemo initialState={state} initialSamples={ledger.dataset.samples} />
}
