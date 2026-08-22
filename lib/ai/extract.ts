/**
 * lib/ai/extract.ts
 *
 * Extraction service: composes system prompt + Mistral client + Zod validation.
 * Returns Zod-validated ExtractedTransaction[].
 *
 * All dependencies are injectable so unit tests never touch the network.
 */

import { ZodError } from 'zod'
import { buildExtractionSystemPrompt } from './prompts'
import { ExtractedBatchSchema, ExtractedTransactionSchema } from './schemas'
import type { ExtractedTransaction } from './schemas'
import {
  chatJSON as defaultChatJSON,
  transcribeAudio as defaultTranscribeAudio,
  imageContent,
  DEFAULT_EXTRACTION_MODEL,
} from './mistral'
import type { ContentPart, FetchLike } from './mistral'

// ---------------------------------------------------------------------------
// Public constants
// ---------------------------------------------------------------------------

/** The model used for text + vision extraction. Logged in raw_captures (R7). */
export const EXTRACTION_MODEL = DEFAULT_EXTRACTION_MODEL

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/**
 * Context passed through to the system-prompt builder.
 * Mirrors BuildExtractionSystemPromptOpts (minus internal fields).
 */
export interface ExtractContext {
  /** Today's date string, e.g. "2026-07-03". Injected for relative-date resolution. */
  today: string
  /** Names / masked refs of the user's own accounts for self-transfer detection. */
  ownAccounts?: string[]
  /** Allowed category names the model must choose from. */
  categories?: string[]
  /** ISO country code (default 'NG'). */
  country?: string
}

/**
 * Injectable dependencies — override in tests with vi.fn() fakes.
 */
export interface ExtractDeps {
  chatJSON?: typeof defaultChatJSON
  transcribeAudio?: typeof defaultTranscribeAudio
  fetchImpl?: FetchLike
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Parse the raw JSON object from the model into ExtractedTransaction[].
 *
 * The model MAY return:
 *   (a) a single ExtractedTransaction object
 *   (b) a { transactions: [...] } batch object
 *
 * Both shapes are accepted and normalised to an array.
 * Throws a descriptive ZodError-derived error on schema failure.
 */
function parseModelOutput(raw: unknown): ExtractedTransaction[] {
  // Try batch shape first
  const batchResult = ExtractedBatchSchema.safeParse(raw)
  if (batchResult.success) {
    return batchResult.data.transactions
  }

  // Try single-transaction shape
  const singleResult = ExtractedTransactionSchema.safeParse(raw)
  if (singleResult.success) {
    return [singleResult.data]
  }

  // Neither shape matched — surface the batch error (more descriptive for multi-tx)
  const err = batchResult.error as ZodError
  const issues = err.issues
    .map((i) => `  ${i.path.join('.')}: ${i.message}`)
    .join('\n')
  throw new Error(
    `Extraction schema validation failed. Model output did not match ExtractedTransaction or ExtractedBatch:\n${issues}`,
  )
}

// ---------------------------------------------------------------------------
// Public API
// ---------------------------------------------------------------------------

/**
 * Extract transactions from a raw text string (SMS, paste, WhatsApp, etc.).
 */
export async function extractFromText(
  raw: string,
  ctx: ExtractContext,
  deps: ExtractDeps = {},
): Promise<ExtractedTransaction[]> {
  const { chatJSON = defaultChatJSON, fetchImpl } = deps

  const system = buildExtractionSystemPrompt({
    today: ctx.today,
    ownAccounts: ctx.ownAccounts,
    categories: ctx.categories,
    country: ctx.country,
  })

  const result = await chatJSON({ system, user: raw, fetchImpl })
  return parseModelOutput(result)
}

/**
 * Extract transactions from a base64-encoded image (receipt screenshot).
 * Uses vision content (text prompt + image_url part).
 */
export async function extractFromImage(
  base64: string,
  ctx: ExtractContext,
  deps: ExtractDeps = {},
  /**
   * The image's ACTUAL media type.
   *
   * Defaulted to PNG for backwards compatibility, but callers must pass it. Every receipt photo is a
   * JPEG, and `imageContent` builds a data URL from this string — so leaving it at the default sent
   * every phone photo to the vision model mislabelled. The model then could not decode it, and
   * instead of failing it answered the text half of the prompt alone and INVENTED a plausible
   * transaction. A fabricated row returned as an extraction is worse than an error.
   */
  mimeType = 'image/png',
): Promise<ExtractedTransaction[]> {
  const { chatJSON = defaultChatJSON, fetchImpl } = deps

  const system = buildExtractionSystemPrompt({
    today: ctx.today,
    ownAccounts: ctx.ownAccounts,
    categories: ctx.categories,
    country: ctx.country,
  })

  const visionParts: ContentPart[] = imageContent(
    'Extract transaction data from this receipt image.',
    base64,
    mimeType,
  )

  const result = await chatJSON({ system, user: visionParts, fetchImpl })
  return parseModelOutput(result)
}

/**
 * Extract transactions from an audio Blob.
 * Transcribes via Voxtral, then runs text extraction on the transcript.
 */
export async function extractFromAudio(
  file: Blob,
  ctx: ExtractContext,
  deps: ExtractDeps = {},
): Promise<ExtractedTransaction[]> {
  const {
    transcribeAudio = defaultTranscribeAudio,
    chatJSON = defaultChatJSON,
    fetchImpl,
  } = deps

  // Step 1: Transcribe audio → text
  const transcript = await transcribeAudio(file, { fetchImpl })

  // Step 2: Extract from transcript text (reuse text path but with explicit dep)
  return extractFromText(transcript, ctx, { chatJSON, fetchImpl })
}
