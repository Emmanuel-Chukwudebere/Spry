/**
 * app/api/chat/route.ts — R12 POST /api/chat (the coach / Q&A endpoint).
 *
 * Body: { message: string, history?: { role: 'user'|'assistant', content: string }[] }.
 * Returns: { text, toolCalls } — non-streaming JSON for now (streaming is a
 * later nicety; the shape is assistant-ui-friendly).
 *
 * Node runtime: the coach tools read through the Supabase DB client, and the
 * Mistral call uses the server-only MISTRAL_API_KEY. Logic (auth, validation,
 * agent orchestration) lives in lib/coach/http.ts. Per-day chat-cap gating is
 * R-PRICE's job (a hook comment marks where it slots in).
 */
export const runtime = 'nodejs'

import { handleChat } from '@/lib/coach/http'

export async function POST(request: Request): Promise<Response> {
  return handleChat(request)
}
