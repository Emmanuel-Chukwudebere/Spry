/**
 * app/api/insights/summary/route.ts — R10 GET /api/insights/summary
 * Query: ?month=YYYY-MM (defaults to current month).
 * Node runtime: reads through the Supabase DB client. Logic in lib/insights/http.ts.
 */
export const runtime = 'nodejs'

import { handleSummary } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleSummary(request)
}
