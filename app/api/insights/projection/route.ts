/**
 * app/api/insights/projection/route.ts — R10 GET /api/insights/projection
 * Query: ?month=YYYY-MM & ?asOf=YYYY-MM-DD (defaults: current month + today).
 */
export const runtime = 'nodejs'

import { handleProjection } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleProjection(request)
}
