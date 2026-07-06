/**
 * app/api/ingest/voice/route.ts
 *
 * R8 — POST /api/ingest/voice
 *
 * Accepts multipart/form-data audio (field "audio" or "file") → channel 'voice'.
 * The pipeline's extractAudio transcribes (Voxtral) then extracts. Persists
 * auto-saved txns, returns { autoSaved, pending, duplicates, savedIds, rawCaptureId }.
 */
export const runtime = 'nodejs'

import { handleCapture, parseVoiceInput } from '@/lib/ingest/http'

export async function POST(request: Request): Promise<Response> {
  return handleCapture(request, parseVoiceInput)
}
