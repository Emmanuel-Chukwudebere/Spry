/**
 * app/api/insights/by-category/route.ts — R10 GET /api/insights/by-category
 * Query: ?month=YYYY-MM (defaults to current month). Expense rollup by category.
 */
export const runtime = 'nodejs'

import { handleByCategory } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleByCategory(request)
}
