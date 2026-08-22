/**
 * lib/ingest/http.ts
 *
 * R8 — Shared capture-route logic (framework-thin).
 *
 * The actual App Router route files (app/api/ingest/<channel>/route.ts) are tiny
 * wrappers that pick a per-channel input parser and delegate to handleCapture
 * here. This split exists so the route LOGIC is unit-testable WITHOUT a live
 * server, DB, or network: every collaborator (the Supabase client factory, the
 * auth gate, the pipeline, the persistence adapter, the context loader, the
 * rate-limit seam) is INJECTED via `deps`. Production wiring uses the real ones.
 *
 * PIPELINE FLOW per request:
 *   1. getUser() gate            → 401 { error: 'unauthorized' } when no user.
 *   2. checkRateLimit (seam)     → 429 { error: 'rate_limited' } when !ok.
 *   3. parse + validate input    → 400 { error: 'bad_request', message } on bad input.
 *   4. load IngestContext (RLS)  → accounts, categories, timezone, today.
 *   5. run pipeline (R7)         → 422 { error: 'could_not_parse' } on extractor failure.
 *   6. persist autoSaved (R8)    → append-only raw_capture + auto txns (dedup-safe).
 *   7. 200 { autoSaved, pending, duplicates, savedIds, rawCaptureId }.
 *
 * SECURITY:
 *   - user_id comes ONLY from the server-revalidated getUser() — never client input.
 *   - Errors are wrapped in friendly, static messages; raw error text / secrets
 *     (e.g. anything from the Mistral client) are NEVER echoed to the client.
 *   - Writes go through the request-scoped, RLS-enforcing anon client.
 */

import type {
  RawCapture,
  IngestChannel,
  IngestResult,
  PipelineDeps,
} from './pipeline'
import { ingest as defaultIngest } from './pipeline'
import { persistIngest as defaultPersistIngest } from './persist'
import type { PersistResult, PersistSupabaseClient } from './persist'
import {
  getIngestContext as defaultGetIngestContext,
  type IngestContextData,
  type QuerySupabaseClient,
} from '@/lib/db/queries'
import {
  checkRateLimit as checkRateLimitImpl,
  type RateLimitResult,
} from './ratelimit'
import {
  rateLimitDepsFor,
  type EnforceSupabaseClient,
} from '@/lib/billing/enforce'

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

/** The subset of the Supabase client the handler itself touches directly. */
export interface IngestSupabaseClient {
  auth: {
    getUser: () => Promise<{ data: { user: { id: string } | null } }>
  }
  from: (table: string) => unknown
}

/** A validated capture, minus the trusted userId (the handler stamps that). */
export interface CaptureInput {
  channel: IngestChannel
  rawText?: string
  imageBase64?: string
  audio?: Blob
}

/** Result of parsing/validating the incoming request into a capture. */
export type ParseResult =
  | { ok: true; capture: CaptureInput }
  | { ok: false; message: string }

export type InputParser = (request: Request) => Promise<ParseResult>

/** Injectable collaborators — production uses the real ones; tests fake them. */
export interface CaptureDeps {
  createClient?: () => Promise<IngestSupabaseClient>
  getIngestContext?: (
    supabase: QuerySupabaseClient,
    userId: string,
  ) => Promise<IngestContextData>
  ingest?: (
    raw: RawCapture,
    ctx: {
      ownAccounts: IngestContextData['ownAccounts']
      categories: IngestContextData['categories']
      today: string
      timezone: string
      country?: string
    },
    deps?: PipelineDeps,
  ) => Promise<IngestResult>
  persistIngest?: (
    supabase: PersistSupabaseClient,
    userId: string,
    result: IngestResult,
  ) => Promise<PersistResult>
  /**
   * Rate-limit seam. Defaults to the real entitlements + usage-counter check
   * (R-PRICE) bound to the request-scoped RLS client. Tests inject a fake. May
   * be sync or async — the handler always `await`s it.
   */
  checkRateLimit?: (
    userId: string,
    metric: 'ingest',
  ) => RateLimitResult | Promise<RateLimitResult>
  /** Pipeline deps (injected extractors in tests; undefined → real Mistral). */
  pipelineDeps?: PipelineDeps
  /** Injected clock for deterministic `today`. */
  now?: () => Date
}

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------

/** JSON response helper — bulletproof across runtimes (no NextResponse dep). */
function json(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  })
}

/** Today's date as YYYY-MM-DD in the given IANA timezone. */
function todayInTimezone(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/** Lazily load the real request-scoped client (imports next/headers). */
async function loadRealCreateClient(): Promise<IngestSupabaseClient> {
  const mod = await import('@/lib/supabase/server')
  return (await mod.createClient()) as unknown as IngestSupabaseClient
}

// ---------------------------------------------------------------------------
// Core handler
// ---------------------------------------------------------------------------

export async function handleCapture(
  request: Request,
  parseInput: InputParser,
  deps: CaptureDeps = {},
): Promise<Response> {
  const {
    createClient = loadRealCreateClient,
    getIngestContext = defaultGetIngestContext,
    ingest = defaultIngest,
    persistIngest = defaultPersistIngest,
    pipelineDeps,
    now = () => new Date(),
  } = deps

  // --- 1. Auth gate (server-revalidated; never trust client-supplied ids) ---
  const supabase = await createClient()
  const { data } = await supabase.auth.getUser()
  const user = data?.user ?? null
  if (!user) {
    return json(401, { error: 'unauthorized' })
  }

  // --- 2. Rate-limit seam (R-PRICE: aiParsesPerMonth entitlement + counter) ---
  // Default binds the real check to this request's RLS client; tests inject a fake.
  const checkRateLimit =
    deps.checkRateLimit ??
    ((userId: string, metric: 'ingest') =>
      checkRateLimitImpl(
        userId,
        metric,
        rateLimitDepsFor(supabase as unknown as EnforceSupabaseClient),
      ))
  const rl = await checkRateLimit(user.id, 'ingest')
  if (!rl.ok) {
    return json(429, {
      error: 'rate_limited',
      message: 'You have hit your capture limit. Please try again later.',
      ...(rl.retryAfter !== undefined ? { retryAfter: rl.retryAfter } : {}),
      ...(rl.currentPlan !== undefined ? { currentPlan: rl.currentPlan } : {}),
      ...(rl.requiredPlan !== undefined ? { requiredPlan: rl.requiredPlan } : {}),
    })
  }

  // --- 3. Parse + validate input ---
  let parsed: ParseResult
  try {
    parsed = await parseInput(request)
  } catch {
    return json(400, {
      error: 'bad_request',
      message: 'Could not read the request body.',
    })
  }
  if (!parsed.ok) {
    return json(400, { error: 'bad_request', message: parsed.message })
  }

  // --- 4. Load per-request context (RLS-scoped reads) ---
  const ctx = await getIngestContext(
    supabase as unknown as QuerySupabaseClient,
    user.id,
  )
  const today = todayInTimezone(now(), ctx.timezone)

  const raw: RawCapture = {
    userId: user.id,
    channel: parsed.capture.channel,
    rawText: parsed.capture.rawText,
    imageBase64: parsed.capture.imageBase64,
    audio: parsed.capture.audio,
  }

  // --- 5. Run the ingestion pipeline (R7). Extractor errors → 422, no leak. ---
  let result: IngestResult
  try {
    result = await ingest(
      raw,
      {
        ownAccounts: ctx.ownAccounts,
        categories: ctx.categories,
        today,
        timezone: ctx.timezone,
        /* The profile's country, not a constant: it selects the extraction prompt's default
           currency, so hardcoding it read every capture as Nigerian. */
        country: ctx.country ?? undefined,
      },
      pipelineDeps,
    )
  } catch {
    return json(422, {
      error: 'could_not_parse',
      message:
        'We could not read a transaction from that. Try rephrasing or adding more detail.',
    })
  }

  // --- 6. Persist autoSaved txns + append-only audit row. ---
  let persisted: PersistResult
  try {
    persisted = await persistIngest(
      supabase as unknown as PersistSupabaseClient,
      user.id,
      result,
    )
  } catch {
    // A persistence failure is a server error, not a parse failure. Generic
    // message — never leak the DB error text.
    return json(500, {
      error: 'server_error',
      message: 'We captured your input but could not save it. Please retry.',
    })
  }

  // --- 7. Success. pending txns are returned for client confirmation only. ---
  return json(200, {
    autoSaved: result.autoSaved,
    pending: result.pending,
    duplicates: result.duplicatesDropped,
    savedIds: persisted.savedIds,
    rawCaptureId: persisted.rawCaptureId,
  })
}

// ---------------------------------------------------------------------------
// Per-channel input parsers
// ---------------------------------------------------------------------------

/** Max raw-text length we accept (defensive; keeps prompt + payload bounded). */
const MAX_TEXT_LEN = 20_000

/**
 * POST { text: string, channel?: 'nl' | 'paste' | 'sms' }.
 * `channel` defaults to 'nl'; 'paste' is treated as free-form 'nl'; 'sms' is
 * kept as-is so the SMS-decoding prompt path is used. Any other value → 400.
 */
export const parseTextInput: InputParser = async (request) => {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return { ok: false, message: 'Request body must be valid JSON.' }
  }
  if (!body || typeof body !== 'object') {
    return { ok: false, message: 'Request body must be a JSON object.' }
  }
  const { text, channel } = body as { text?: unknown; channel?: unknown }
  if (typeof text !== 'string' || text.trim().length === 0) {
    return { ok: false, message: 'A non-empty "text" field is required.' }
  }
  if (text.length > MAX_TEXT_LEN) {
    return { ok: false, message: 'That text is too long to process.' }
  }

  let resolvedChannel: IngestChannel
  if (channel === undefined || channel === 'nl' || channel === 'paste') {
    resolvedChannel = 'nl'
  } else if (channel === 'sms') {
    resolvedChannel = 'sms'
  } else {
    return {
      ok: false,
      message: 'channel must be one of "nl", "paste", or "sms".',
    }
  }

  return { ok: true, capture: { channel: resolvedChannel, rawText: text } }
}

/**
 * POST multipart (field "image" or "file") OR JSON { imageBase64: string }.
 * → channel 'receipt'.
 */
export const parseReceiptInput: InputParser = async (request) => {
  const contentType = request.headers?.get?.('content-type') ?? ''

  if (contentType.includes('multipart/form-data')) {
    let form: FormData
    try {
      form = await request.formData()
    } catch {
      return { ok: false, message: 'Could not read the uploaded file.' }
    }
    const file = (form.get('image') ?? form.get('file')) as unknown
    if (!file || typeof file === 'string') {
      return { ok: false, message: 'An image file is required.' }
    }
    const base64 = await blobToBase64(file as Blob)
    if (!base64) {
      return { ok: false, message: 'The uploaded image was empty.' }
    }
    return { ok: true, capture: { channel: 'receipt', imageBase64: base64 } }
  }

  // JSON { imageBase64 }
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return { ok: false, message: 'Send a multipart file or JSON { imageBase64 }.' }
  }
  const { imageBase64 } = (body ?? {}) as { imageBase64?: unknown }
  if (typeof imageBase64 !== 'string' || imageBase64.length === 0) {
    return { ok: false, message: 'A non-empty "imageBase64" field is required.' }
  }
  return { ok: true, capture: { channel: 'receipt', imageBase64 } }
}

/**
 * POST multipart audio (field "audio" or "file") → channel 'voice'.
 * The pipeline's extractAudio handles transcription (Voxtral).
 */
export const parseVoiceInput: InputParser = async (request) => {
  let form: FormData
  try {
    form = await request.formData()
  } catch {
    return { ok: false, message: 'Send an audio file as multipart/form-data.' }
  }
  const file = (form.get('audio') ?? form.get('file')) as unknown
  if (!file || typeof file === 'string') {
    return { ok: false, message: 'An audio file is required.' }
  }
  return { ok: true, capture: { channel: 'voice', audio: file as Blob } }
}

/** Read a Blob/File into a base64 string. Returns '' when empty. */
async function blobToBase64(blob: Blob): Promise<string> {
  const buf = Buffer.from(await blob.arrayBuffer())
  return buf.toString('base64')
}
