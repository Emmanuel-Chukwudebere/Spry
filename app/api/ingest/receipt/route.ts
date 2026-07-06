/**
 * app/api/ingest/receipt/route.ts
 *
 * R8 — POST /api/ingest/receipt
 *
 * Accepts multipart/form-data (field "image" or "file") OR JSON { imageBase64 }.
 * → channel 'receipt'. Runs vision extraction via the pipeline, persists
 * auto-saved txns, returns { autoSaved, pending, duplicates, savedIds, rawCaptureId }.
 */
export const runtime = 'nodejs'

import { handleCapture, parseReceiptInput } from '@/lib/ingest/http'

export async function POST(request: Request): Promise<Response> {
  return handleCapture(request, parseReceiptInput)
}
