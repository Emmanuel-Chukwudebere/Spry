/**
 * app/api/insights/fx/route.ts — R10 GET /api/insights/fx
 * Query: ?quote=CUR (default NGN) & ?from&to (YYYY-MM-DD). FX position for USD earners.
 */
export const runtime = 'nodejs'

import { handleFx } from '@/lib/insights/http'

export async function GET(request: Request): Promise<Response> {
  return handleFx(request)
}
