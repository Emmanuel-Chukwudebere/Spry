/**
 * app/api/cron/debt-reminders/route.ts — R15 daily debt due/overdue reminders.
 * Scheduled by Vercel Cron. Secured by CRON_SECRET bearer. Service-role sweep
 * (emits nudges for active, dated debts that are overdue or due soon).
 */
export const runtime = 'nodejs'
export const maxDuration = 300

import { handleCronJob } from '@/lib/jobs/http'
import { runDebtReminders } from '@/lib/jobs/sweep'
import { createAdminClient } from '@/lib/supabase/admin'
import type { JobsAdminClient } from '@/lib/jobs/store'

async function run(request: Request): Promise<Response> {
  return handleCronJob(request, {
    runJob: () =>
      runDebtReminders({ client: createAdminClient() as unknown as JobsAdminClient }),
  })
}

export const GET = run
export const POST = run
