/**
 * app/api/cron/fx-refresh/route.ts — R13 shared FX-rate cache refresh.
 * Scheduled by Vercel Cron. Secured by CRON_SECRET bearer. Service-role write to
 * the shared fx_rates table (no user_id). Info-only rates (no margin/custody).
 */
export const runtime = 'nodejs'
export const maxDuration = 60

import { handleCronJob } from '@/lib/jobs/http'
import { runFxRefresh } from '@/lib/jobs/sweep'
import { makeFxFetcher } from '@/lib/jobs/fx'
import { createAdminClient } from '@/lib/supabase/admin'
import type { JobsAdminClient } from '@/lib/jobs/store'

async function run(request: Request): Promise<Response> {
  return handleCronJob(request, {
    runJob: () =>
      runFxRefresh({
        client: createAdminClient() as unknown as JobsAdminClient,
        fetchRates: makeFxFetcher(),
      }),
  })
}

export const GET = run
export const POST = run
