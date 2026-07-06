/**
 * app/api/insights/leaks/route.ts — R10 GET /api/insights/leaks
 * Query: ?from&to (YYYY-MM-DD; default = trailing 12 months). Subscription/leak detection (PAID).
 */
export const runtime = 'nodejs'

import { handleLeaks } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleLeaks(request)
}
