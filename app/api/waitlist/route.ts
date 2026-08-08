/**
 * app/api/waitlist/route.ts — POST /api/waitlist
 *
 * Public, unauthenticated coming-soon signup. Adds the address to the Resend
 * audience and sends a confirmation. All logic (validation, rate limiting,
 * provider calls) lives in lib/waitlist/* so it is unit-testable; this file is
 * the framework wrapper.
 *
 * Node runtime: reads server-only env (RESEND_API_KEY).
 */
export const runtime = 'nodejs'

import { handleWaitlistSignup } from '@/lib/waitlist/http'

export async function POST(request: Request): Promise<Response> {
  return handleWaitlistSignup(request)
}
