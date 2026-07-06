/**
 * app/api/ingest/text/route.ts
 *
 * R8 — POST /api/ingest/text
 *
 * Body: { text: string, channel?: 'nl' | 'paste' | 'sms' }  (channel defaults 'nl')
 * Runs the ingestion pipeline, persists auto-saved txns, returns
 * { autoSaved, pending, duplicates, savedIds, rawCaptureId }.
 *
 * Node runtime: the pipeline touches the Mistral client + Supabase (DB), neither
 * of which is Edge-safe. All logic lives in lib/ingest/http.ts (testable).
 */
export const runtime = 'nodejs'

import { handleCapture, parseTextInput } from '@/lib/ingest/http'

export async function POST(request: Request): Promise<Response> {
  return handleCapture(request, parseTextInput)
}
