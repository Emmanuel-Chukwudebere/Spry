/**
 * app/api/cron/recurring-scan/route.ts — R13 recurring/subscription scan.
 * Scheduled by Vercel Cron (see vercel.ts crons). Secured by CRON_SECRET bearer
 * (handleCronJob). Runs the service-role sweep; no user session.
 */
export const runtime = 'nodejs'
export const maxDuration = 300 // sweeps iterate all users; allow the full window

import { handleCronJob } from '@/lib/jobs/http'
import { runRecurringScan } from '@/lib/jobs/sweep'
import { createAdminClient } from '@/lib/supabase/admin'
import type { JobsAdminClient } from '@/lib/jobs/store'

async function run(request: Request): Promise<Response> {
  return handleCronJob(request, {
    runJob: () =>
      runRecurringScan({ client: createAdminClient() as unknown as JobsAdminClient }),
  })
}

// Vercel Cron issues GET; allow POST too for manual/external triggers.
export const GET = run
export const POST = run
