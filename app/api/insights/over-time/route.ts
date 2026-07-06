/**
 * app/api/insights/over-time/route.ts — R10 GET /api/insights/over-time
 * Query: ?from&to (YYYY-MM-DD) & ?granularity=day|week|month (defaults: current month, day).
 */
export const runtime = 'nodejs'

import { handleOverTime } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleOverTime(request)
}
