/**
 * app/api/cron/nudges/route.ts — R13 budget nudges (over / projected overspend).
 * Scheduled by Vercel Cron. Secured by CRON_SECRET bearer. Service-role sweep.
 */
export const runtime = 'nodejs'
export const maxDuration = 300

import { handleCronJob } from '@/lib/jobs/http'
import { runNudges } from '@/lib/jobs/sweep'
import { createAdminClient } from '@/lib/supabase/admin'
import type { JobsAdminClient } from '@/lib/jobs/store'

async function run(request: Request): Promise<Response> {
  return handleCronJob(request, {
    runJob: () => runNudges({ client: createAdminClient() as unknown as JobsAdminClient }),
  })
}

export const GET = run
export const POST = run
