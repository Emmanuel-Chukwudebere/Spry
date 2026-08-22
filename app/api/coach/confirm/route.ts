/**
 * app/api/coach/confirm/route.ts — POST /api/coach/confirm.
 *
 * Applies or declines a mutation the coach held for the user's agreement.
 *
 * Body: { confirmationId: string, decision: 'confirm' | 'reject' }.
 * Returns: { state, summary, result? }.
 *
 * The body deliberately does NOT carry the tool or its arguments — those are read from
 * `chat_confirmations`, so what runs is what the user was shown. Logic lives in
 * lib/coach/confirm.ts; this file is the framework shim.
 *
 * Node runtime: the tools read through the Supabase client under the user's session.
 */
export const runtime = 'nodejs'

import { handleConfirm } from '@/lib/coach/confirm'

export async function POST(request: Request): Promise<Response> {
  return handleConfirm(request)
}
