/**
 * app/api/insights/budgets/route.ts — R10 GET /api/insights/budgets
 * Query: ?month=YYYY-MM (defaults to current month). Budget vs actual.
 */
export const runtime = 'nodejs'

import { handleBudgets } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleBudgets(request)
}
