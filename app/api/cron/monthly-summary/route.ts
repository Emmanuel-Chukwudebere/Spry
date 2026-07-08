/**
 * app/api/cron/monthly-summary/route.ts — R13 prior-month recap + recap nudge.
 * Scheduled by Vercel Cron on the 1st. Secured by CRON_SECRET bearer.
 * Service-role sweep (prior calendar month relative to the run date).
 */
export const runtime = 'nodejs'
export const maxDuration = 300

import { handleCronJob } from '@/lib/jobs/http'
import { runMonthlySummary } from '@/lib/jobs/sweep'
import { createAdminClient } from '@/lib/supabase/admin'
import type { JobsAdminClient } from '@/lib/jobs/store'

async function run(request: Request): Promise<Response> {
  return handleCronJob(request, {
    runJob: () =>
      runMonthlySummary({ client: createAdminClient() as unknown as JobsAdminClient }),
  })
}

export const GET = run
export const POST = run
