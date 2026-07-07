/**
 * app/api/tax/estimate/route.ts — R11 GET /api/tax/estimate
 * Query: ?year=YYYY (default prior year), ?annualRent=<kobo>. Node runtime.
 * Logic in lib/tax/http.ts. Paid-tier gating handled by R-PRICE.
 */
export const runtime = 'nodejs'

import { handleTaxEstimate } from '@/lib/tax/http'

export async function GET(request: Request): Promise<Response> {
  return handleTaxEstimate(request)
}
