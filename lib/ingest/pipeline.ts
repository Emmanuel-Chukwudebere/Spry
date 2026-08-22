/**
 * lib/ingest/pipeline.ts
 *
 * R7 — INGESTION PIPELINE (the glue).
 *
 * Turns a raw capture (SMS / receipt / voice / WhatsApp / manual / NL) into a
 * set of persisted-or-proposed transactions by COMPOSING the modules already
 * built — it is NOT a re-implementation of any of them:
 *
 *   R3  lib/ai/extract         → route channel to the right extractor
 *   R4  lib/intelligence/*     → self-transfer detection + leg linking (netting)
 *   R5  lib/intelligence/dedup → cross-source dedup + deterministic dedup_hash
 *
 * DESIGN:
 *   - PURE orchestration. Every source of nondeterminism (the model extractors,
 *     the persist sink, and `now`) is INJECTED via `deps`, so unit tests never
 *     touch the network or the DB. Defaults wire the real R3 extractors.
 *   - Money is ALWAYS integer minor units (kobo). No floats.
 *   - Persistence + RLS are R8's concern: this module only PREPARES rows and an
 *     append-only raw-capture audit record, then DELEGATES to `deps.persist`.
 *
 * TWO LOAD-BEARING CONTRACTS (from prior reviews):
 *
 *   1. credit/debit → income/expense mapping happens HERE, deterministically,
 *      AFTER netting — never in the LLM. A confirmed self-transfer leg keeps its
 *      income/expense `type` but is flagged `isTransfer=true` so R4/R6 exclude it
 *      from income/expense totals.
 *
 *   2. dedup_hash is persisted ONLY when the dedup basis is 'external_ref'. A
 *      heuristic-basis hash can collide for two genuinely DISTINCT transactions
 *      (same amount+minute, no counterparty); persisting it would let the
 *      (user_id, dedup_hash) partial unique index (migration 0005) force-merge
 *      them and silently HIDE money. For heuristic basis we leave dedup_hash
 *      NULL. See dedup.ts header + 0005_dedup_index.sql.
 */

import {
  extractFromText as defaultExtractText,
  extractFromImage as defaultExtractImage,
  extractFromAudio as defaultExtractAudio,
  EXTRACTION_MODEL,
} from '@/lib/ai/extract'
import type { ExtractContext } from '@/lib/ai/extract'
import type { ExtractedTransaction } from '@/lib/ai/schemas'
import {
  detectSelfTransfer,
  linkTransferLegs,
  type NettableTxn,
} from '@/lib/intelligence/netting'
import type { OwnAccount } from '@/lib/intelligence/accounts'
import {
  computeDedupHash,
  dedupeTransactions,
  type DedupableTxn,
} from '@/lib/intelligence/dedup'

// ---------------------------------------------------------------------------
// Constants
// ---------------------------------------------------------------------------

/** Default confidence at/above which a txn may auto-save (else → review). */
export const DEFAULT_AUTO_SAVE_THRESHOLD = 0.85

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type IngestChannel =
  | 'sms'
  | 'receipt'
  | 'voice'
  | 'whatsapp'
  | 'manual'
  | 'nl'
  // Forwarded bank mail, via the Cloudflare Email Worker → /api/ingest/email.
  // Routed to extractText below alongside sms/whatsapp: by the time it reaches the
  // pipeline it IS text, and the bank's own wording is what the SMS-decoding prompt
  // is tuned for — a forwarded alert and an SMS alert say the same thing.
  | 'email'

/** A raw, un-extracted capture from one of the ingestion channels. */
export interface RawCapture {
  userId: string
  channel: IngestChannel
  /** Present for text channels (sms, whatsapp, manual, nl). */
  rawText?: string
  /** Base64-encoded image for the receipt channel. */
  imageBase64?: string
  /**
   * The image's media type, e.g. 'image/jpeg'. Required in practice for the receipt channel: the
   * vision request embeds it in a data URL, and a wrong one makes the image undecodable — after
   * which the model answers the prompt's text half alone and invents a transaction rather than
   * failing.
   */
  imageMimeType?: string
  /** Audio blob for the voice channel. */
  audio?: Blob
}

/**
 * A transaction prepared for persistence into the `transactions` table.
 * Shape mirrors the table columns (camelCase); R8 maps this to a DB insert.
 * `amountCents` is a POSITIVE integer minor unit; sign is carried by `type`.
 */
export interface PreparedTxn {
  userId: string
  accountId: string | null
  amountCents: number
  currency: string
  type: 'income' | 'expense'
  categoryId: string | null
  counterparty: string | null
  merchant: string | null
  /** ISO calendar date YYYY-MM-DD (derived from occurred_at). */
  occurredOn: string
  source: IngestChannel
  isTransfer: boolean
  transferGroupId: string | null
  externalRef: string | null
  /** SET only for external_ref-basis dedup; NULL for heuristic basis. */
  dedupHash: string | null
  confidence: number
  reviewStatus: 'auto' | 'pending'
}

/**
 * Append-only audit record for `raw_captures`. Stores the original input +
 * extraction metadata so the model can be re-run and an audit trail produced.
 */
export interface RawCaptureRecord {
  userId: string
  channel: IngestChannel
  rawText: string | null
  /** Storage path for image/audio media; filled by the persistence layer (R8). */
  mediaPath: string | null
  /** Model used for extraction (logged for reproducibility). */
  model: string
  /** Overall capture confidence (min across extracted txns), or null when empty. */
  confidence: number | null
  /** When the pipeline processed this capture (injected `now`). */
  capturedAt: string
}

/** Deterministic per-request context: the user's accounts, categories, date. */
export interface IngestContext {
  ownAccounts: OwnAccount[]
  categories: { id: string; name: string }[]
  /** Today's date YYYY-MM-DD, for relative-date resolution in extraction. */
  today: string
  /** Confidence gate; defaults to DEFAULT_AUTO_SAVE_THRESHOLD (0.85). */
  autoSaveThreshold?: number
  /** User's timezone (IANA, e.g. 'Africa/Lagos') for occurredOn date extraction; defaults to 'Africa/Lagos'. */
  timezone?: string
  /**
   * ISO country code, selecting the extraction prompt's rail-code glossary, date conventions, and
   * DEFAULT CURRENCY. Defaults to 'NG', the launch market.
   *
   * This used to be hardcoded to 'NG' one function below, which meant every capture from anywhere
   * was read as Nigerian: an amount written "£12.40" survived because the symbol is explicit, but
   * "maybe a fiver" came back as NGN 500. The country was already being resolved from the user's
   * profile to pick a timezone and then thrown away — so the fix is threading a value that existed,
   * not finding a new one.
   */
  country?: string
}

type TextExtractor = (
  raw: string,
  ctx: ExtractContext,
) => Promise<ExtractedTransaction[]>
type ImageExtractor = (
  base64: string,
  ctx: ExtractContext,
  deps?: Record<string, unknown>,
  mimeType?: string,
) => Promise<ExtractedTransaction[]>
type AudioExtractor = (
  audio: Blob,
  ctx: ExtractContext,
) => Promise<ExtractedTransaction[]>

/** Injectable dependencies — override in tests with fakes. */
export interface PipelineDeps {
  extractText?: TextExtractor
  extractImage?: ImageExtractor
  extractAudio?: AudioExtractor
  /** Persistence sink (R8). Receives prepared rows + the raw-capture audit record. */
  persist?: (rows: PreparedTxn[], raw: RawCaptureRecord) => Promise<unknown>
  /** Injected clock for deterministic timestamps. */
  now?: () => string
}

export interface IngestResult {
  prepared: PreparedTxn[]
  autoSaved: PreparedTxn[]
  pending: PreparedTxn[]
  duplicatesDropped: number
  rawCapture: RawCaptureRecord
}

// ---------------------------------------------------------------------------
// Internal helpers
// ---------------------------------------------------------------------------

/**
 * Convert an ISO 8601 timestamp to YYYY-MM-DD in the given IANA timezone.
 * If the input is already a bare YYYY-MM-DD (length 10), return it as-is.
 * Pure/deterministic; uses Intl.DateTimeFormat (locale en-CA → YYYY-MM-DD).
 */
function isoToLocalDate(iso: string, timeZone: string): string {
  if (iso.length === 10 && /^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return iso
  }
  const dt = new Date(iso)
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(dt)
}

/**
 * Map a category NAME (from the model) to a category id in the user's list.
 * Case-insensitive, trimmed. Returns null when absent or unknown — we never
 * invent a category the user does not have.
 */
function mapCategoryNameToId(
  name: string | null,
  categories: { id: string; name: string }[],
): string | null {
  if (!name) return null
  const target = name.toLowerCase().trim()
  const found = categories.find((c) => c.name.toLowerCase().trim() === target)
  return found ? found.id : null
}

/**
 * Build the R3 ExtractContext from the pipeline's IngestContext. Own-account
 * refs are passed as hints only; the AUTHORITATIVE self-transfer decision is
 * made by the deterministic R4 registry, not the prompt.
 */
function toExtractContext(ctx: IngestContext): ExtractContext {
  const ownAccounts = ctx.ownAccounts
    .map((a) => a.accountRef)
    .filter((r): r is string => Boolean(r))
  return {
    today: ctx.today,
    ownAccounts,
    categories: ctx.categories.map((c) => c.name),
    country: ctx.country ?? 'NG',
  }
}

// ---------------------------------------------------------------------------
// Public API — ingest
// ---------------------------------------------------------------------------

/**
 * Run the full ingestion pipeline for one raw capture.
 *
 * Steps:
 *   1. Route by channel → the right R3 extractor → ExtractedTransaction[].
 *   2. R4: detect self-transfer per txn; link legs across the batch → group ids.
 *   3. Map category NAME → id (null when unknown).
 *   4. Map direction → type (credit→income, debit→expense). Transfers keep type
 *      but carry isTransfer=true.
 *   5. R5: dedup within the batch; dedup_hash only for external_ref basis.
 *   6. Confidence gate → review_status 'auto' | 'pending'.
 *   7. Produce PreparedTxn[] + a raw-capture audit record; delegate persistence.
 */
export async function ingest(
  raw: RawCapture,
  ctx: IngestContext,
  deps: PipelineDeps = {},
): Promise<IngestResult> {
  const {
    extractText = defaultExtractText,
    extractImage = defaultExtractImage,
    extractAudio = defaultExtractAudio,
    persist,
    now = () => new Date().toISOString(),
  } = deps

  const threshold = ctx.autoSaveThreshold ?? DEFAULT_AUTO_SAVE_THRESHOLD
  const timezone = ctx.timezone ?? 'Africa/Lagos'
  const extractCtx = toExtractContext(ctx)

  // --- Step 1: route by channel to the right extractor ---
  let extracted: ExtractedTransaction[]
  switch (raw.channel) {
    case 'receipt':
      if (!raw.imageBase64) {
        throw new Error('ingest: receipt channel requires imageBase64')
      }
      extracted = await extractImage(
        raw.imageBase64,
        extractCtx,
        undefined,
        raw.imageMimeType ?? 'image/jpeg',
      )
      break
    case 'voice':
      if (!raw.audio) {
        throw new Error('ingest: voice channel requires audio')
      }
      extracted = await extractAudio(raw.audio, extractCtx)
      break
    case 'sms':
    case 'whatsapp':
    // Forwarded bank mail is text by the time it arrives here, and it carries the
    // bank's own wording — which is exactly what the SMS-decoding prompt is tuned
    // for. A forwarded alert and an SMS alert say the same thing.
    case 'email':
    case 'manual':
    case 'nl':
      if (raw.rawText === undefined) {
        throw new Error(`ingest: ${raw.channel} channel requires rawText`)
      }
      extracted = await extractText(raw.rawText, extractCtx)
      break
    default: {
      // Exhaustiveness guard for the channel union.
      const never: never = raw.channel
      throw new Error(`ingest: unsupported channel ${String(never)}`)
    }
  }

  // Stable per-txn working id used to correlate netting + dedup back to source.
  const workId = (i: number) => `w${i}`
  const idToIndex = new Map<string, number>(
    extracted.map((_t, i) => [workId(i), i]),
  )

  // --- Step 2: R4 self-transfer detection + leg linking ---
  const nettables: NettableTxn[] = extracted.map((t, i) => ({
    id: workId(i),
    direction: t.direction,
    amountCents: t.amount_cents,
    counterparty: t.counterparty,
    // The extracted schema carries no source-account ref; rely on name matching.
    accountRef: null,
    occurredAt: t.occurred_at,
    // Unknown at ingest time — detection scans all own accounts.
    accountId: null,
  }))

  const detects = nettables.map((n) => detectSelfTransfer(n, ctx.ownAccounts))
  const { annotated } = linkTransferLegs(nettables, ctx.ownAccounts)

  // --- Step 5 (compute now, apply after dedup): R5 dedup ---
  const dedupables: DedupableTxn[] = extracted.map((t, i) => ({
    id: workId(i),
    direction: t.direction,
    amountCents: t.amount_cents,
    currency: t.currency,
    occurredAt: t.occurred_at,
    counterparty: t.counterparty,
    externalRef: t.external_ref,
    channel: raw.channel,
  }))
  const { unique, duplicates } = dedupeTransactions(dedupables)

  // --- Steps 3, 4, 6, 7: build prepared rows for the kept (unique) txns ---
  const prepared: PreparedTxn[] = unique.map((kept) => {
    const i = idToIndex.get(kept.id as string)!
    const ex = extracted[i]
    const ann = annotated[i]
    const det = detects[i]

    // Step 4: credit → income, debit → expense (deterministic, not the LLM).
    const type: 'income' | 'expense' =
      ex.direction === 'credit' ? 'income' : 'expense'

    // Step 3: category NAME → id (null when unknown).
    const categoryId = mapCategoryNameToId(ex.category, ctx.categories)

    // Step 5 (dedup_hash policy): only persist the hash for external_ref basis.
    const { hash, basis } = computeDedupHash(kept)
    const dedupHash = basis === 'external_ref' ? hash : null

    // Step 6: confidence gate. A self-transfer SIGNAL that was NOT confirmed by
    // pairing is "uncertain" — route to review even at high confidence so we
    // never auto-save something that might be a hidden transfer.
    const selfTransferUncertain = det.isSelfTransfer && !ann.isTransfer
    const reviewStatus: 'auto' | 'pending' =
      ex.confidence >= threshold && !selfTransferUncertain ? 'auto' : 'pending'

    return {
      userId: raw.userId,
      accountId: null,
      amountCents: ex.amount_cents,
      currency: ex.currency,
      type,
      categoryId,
      counterparty: ex.counterparty,
      merchant: ex.counterparty,
      occurredOn: isoToLocalDate(ex.occurred_at, timezone),
      source: raw.channel,
      isTransfer: ann.isTransfer,
      transferGroupId: ann.transferGroupId,
      externalRef: ex.external_ref,
      dedupHash,
      confidence: ex.confidence,
      reviewStatus,
    }
  })

  // --- Step 7: raw-capture audit record ---
  const confidences = extracted.map((e) => e.confidence)
  const captureConfidence =
    confidences.length > 0 ? Math.min(...confidences) : null

  const rawCapture: RawCaptureRecord = {
    userId: raw.userId,
    channel: raw.channel,
    rawText: raw.rawText ?? null,
    mediaPath: null,
    model: EXTRACTION_MODEL,
    confidence: captureConfidence,
    capturedAt: now(),
  }

  const autoSaved = prepared.filter((p) => p.reviewStatus === 'auto')
  const pending = prepared.filter((p) => p.reviewStatus === 'pending')

  const result: IngestResult = {
    prepared,
    autoSaved,
    pending,
    duplicatesDropped: duplicates.length,
    rawCapture,
  }

  if (persist) {
    await persist(prepared, rawCapture)
  }

  return result
}
