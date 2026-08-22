/**
 * app/api/demo/capture/route.ts — POST /api/demo/capture
 *
 * The centrepiece of the demo: whatever a student already has, in — a typed transaction out.
 *
 * THREE INPUTS, THREE REAL PATHS:
 *   text    → `channel: 'sms'`, the text extractor. A forwarded alert, or a sentence typed from memory.
 *   receipt → `channel: 'receipt'`, the VISION extractor. A photo or a screenshot, camera or file.
 *   pdf     → the locked-statement policy. Detected, never asked to unlock.
 *
 * All three run `lib/ingest/pipeline.ts` — the same function `/api/ingest/text`, `/api/ingest/receipt`
 * and the inbound-email Worker call. Nothing about the parsing, the category mapping, the
 * self-transfer detection, the dedup hashing, or the confidence gate is demo-specific. The only
 * substitutions are the CONTEXT (the fixture's accounts and categories instead of a user's) and the
 * SINK (the browser instead of Postgres).
 *
 * That distinction is the whole claim being made on the page, so it is worth being precise about:
 * change one line here and you are demoing something the product does not do.
 *
 * Node runtime: the extractor uses the server-only MISTRAL_API_KEY, and the PDF check uses Buffer.
 */
export const runtime = 'nodejs'

import { ingest, type IngestContext, type RawCapture } from '@/lib/ingest/pipeline'
import { base64ToBytes, isEncryptedPdf, isPdf } from '@/lib/ingest/pdf'
import { lockedPdfMessage, LOCKED_PDF_ROUTES } from '@/lib/ingest/locked-pdf'
import { buildDataset } from '@/lib/demo/dataset'
import {
  buildLedger,
  mergeCaptured,
  parseCaptured,
  parseHome,
  toCaptured,
  MAX_CAPTURED,
} from '@/lib/demo/store'
import { demoState } from '@/lib/demo/service'
import { getLiveFx } from '@/lib/demo/fx'
import { clientKey, demoEnabled, rateLimit, todayInLondon } from '@/lib/demo/guard'

/** Same ceiling the real text-ingest route uses for a single paste. */
const MAX_TEXT = 4_000
/**
 * Ceiling on an uploaded file, in DECODED bytes.
 *
 * 6 MB covers a phone photo without resizing. It is checked against the decoded length rather than
 * the base64 string, because base64 inflates by a third and a limit that silently means 4.5 MB is a
 * limit nobody can reason about.
 */
const MAX_FILE_BYTES = 6 * 1024 * 1024

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...headers },
  })
}

export async function POST(request: Request): Promise<Response> {
  if (!demoEnabled()) return json(404, { error: 'not_found' })

  const rl = rateLimit(clientKey(request))
  if (!rl.ok) {
    return json(429, { error: 'rate_limited' }, { 'retry-after': String(rl.retryAfter) })
  }

  if (!process.env.MISTRAL_API_KEY) {
    /* Named explicitly. "Extraction failed" for a missing key sends whoever is running the demo
       looking for a bug in the pipeline. */
    return json(503, {
      error: 'not_configured',
      message: 'MISTRAL_API_KEY is not set on this deployment, so extraction cannot run.',
    })
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return json(400, { error: 'bad_request', message: 'Body must be valid JSON.' })
  }

  const b = (body ?? {}) as Record<string, unknown>
  const home = parseHome(b.home)
  const today = todayInLondon()
  const existing = parseCaptured(b.captured)
  if (existing.length >= MAX_CAPTURED) {
    return json(429, {
      error: 'demo_full',
      message: 'This demo session has captured all it can hold. Reload to start fresh.',
    })
  }

  const filename = typeof b.filename === 'string' ? b.filename.slice(0, 255) : ''
  const mimeType = typeof b.mimeType === 'string' ? b.mimeType.slice(0, 120) : ''
  const fileBase64 = typeof b.fileBase64 === 'string' ? b.fileBase64 : ''
  const text = typeof b.text === 'string' ? b.text : ''

  const dataset = buildDataset(home, today)
  const ctx: IngestContext = {
    ownAccounts: dataset.accounts,
    categories: dataset.categories.map((c) => ({ id: c.id, name: c.name })),
    today,
    timezone: dataset.persona.timezone,
    /* 'GB'. Without this the pipeline defaults to the launch market and the extraction prompt reads
       an amount with no symbol as naira — so "maybe a fiver" came back as NGN 500 on a sterling
       ledger. The symbol-less case is exactly the one a student's own typed note produces. */
    country: dataset.persona.country,
  }

  // ---------------------------------------------------------------------
  // A FILE was uploaded — a photo, a screenshot, or a statement.
  // ---------------------------------------------------------------------
  if (fileBase64) {
    let bytes: Uint8Array
    try {
      bytes = base64ToBytes(fileBase64)
    } catch {
      return json(400, { error: 'bad_request', message: 'That file could not be decoded.' })
    }
    if (bytes.length === 0) {
      return json(400, { error: 'bad_request', message: 'That file is empty.' })
    }
    if (bytes.length > MAX_FILE_BYTES) {
      return json(400, {
        error: 'too_large',
        message: `That file is ${(bytes.length / 1024 / 1024).toFixed(1)} MB. The limit here is 6 MB.`,
      })
    }

    /**
     * A PDF STATEMENT. Checked BEFORE anything is sent to a model, which is the point: an encrypted
     * file cannot be read by anyone without the password, so paying for a vision call on it would
     * produce a confident answer about a page of noise.
     *
     * Spry never asks for the password. The reply is the four routes that DO work, and it is a
     * result rather than an error — a locked statement is a normal thing to receive, not a fault.
     */
    if (isPdf(mimeType, filename)) {
      const encrypted = isEncryptedPdf(bytes, mimeType, filename)
      if (encrypted) {
        return json(200, {
          captured: existing,
          locked: {
            filename: filename || 'statement.pdf',
            /* The real copy, from the module the email route uses — not a demo paraphrase. If the
               wording changes for users it changes here. */
            message: lockedPdfMessage([filename || 'statement.pdf']),
            routes: LOCKED_PDF_ROUTES,
          },
        })
      }
      /* Unlocked, and honest about the gap: there is no PDF text-layer extractor wired up. Saying so
         is better than sending a compressed content stream to a vision model and reporting whatever
         it invents about it. */
      return json(422, {
        error: 'pdf_unsupported',
        message:
          'That PDF is not password-protected, but a statement text-layer reader is not wired up ' +
          'yet — so this demo will not pretend to read it. The paths that work today are a ' +
          'forwarded alert, a receipt photo, or a typed note.',
      })
    }

    if (!mimeType.startsWith('image/')) {
      return json(400, {
        error: 'unsupported_type',
        message: `${mimeType || 'That file type'} is not something the capture path reads. Send an image or a PDF.`,
      })
    }

    return runPipeline(
      { userId: 'demo', channel: 'receipt', imageBase64: fileBase64, imageMimeType: mimeType },
      ctx,
      dataset,
      existing,
      home,
      today,
      filename || 'photo',
    )
  }

  // ---------------------------------------------------------------------
  // TEXT — a forwarded alert, or a sentence typed from memory.
  // ---------------------------------------------------------------------
  if (text.trim() === '') {
    return json(400, {
      error: 'bad_request',
      message: 'Send either a non-empty "text" field or a "fileBase64".',
    })
  }
  if (text.length > MAX_TEXT) {
    return json(400, { error: 'bad_request', message: 'That capture is too long.' })
  }

  return runPipeline(
    { userId: 'demo', channel: 'sms', rawText: text },
    ctx,
    dataset,
    existing,
    home,
    today,
    'pasted text',
  )
}

/**
 * Run the pipeline and assemble the response.
 *
 * Shared by the text and image paths because everything after the extractor is identical — which is
 * the claim the page makes about the architecture, so the route had better be built that way too.
 */
async function runPipeline(
  raw: RawCapture,
  ctx: IngestContext,
  dataset: ReturnType<typeof buildDataset>,
  existing: ReturnType<typeof parseCaptured>,
  home: ReturnType<typeof parseHome>,
  today: string,
  sourceLabel: string,
): Promise<Response> {
  const startedAt = Date.now()
  let result
  try {
    /* No `persist` dep: the pipeline PREPARES rows and delegates storage, so omitting the sink is a
       supported mode rather than a bypass. */
    result = await ingest(raw, ctx)
  } catch (err) {
    /* An extraction failure is an ORDINARY outcome, not a server fault: a newsletter, a photo with no
       receipt in it, a model hiccup. 422 with a readable reason, and the message is the validation
       detail rather than a generic apology — on this page the reader wants to know which part could
       not be read. */
    return json(422, {
      error: 'extraction_failed',
      message:
        err instanceof Error && err.message.length < 400
          ? err.message
          : `Nothing in that ${sourceLabel} could be read as a transaction.`,
      elapsedMs: Date.now() - startedAt,
    })
  }
  const elapsedMs = Date.now() - startedAt

  const incoming = toCaptured(result.prepared, dataset, `cap-${startedAt}`)
  const merged = mergeCaptured(existing, incoming)
  const captured = [...existing, ...merged.kept]

  const live = await getLiveFx()
  const ledger = buildLedger(home, today, captured, live?.rates ?? [])
  const state = await demoState(ledger, today, live)

  return json(200, {
    captured,
    state,
    capture: {
      elapsedMs,
      model: result.rawCapture.model,
      channel: raw.channel,
      sourceLabel,
      /* Lowest confidence across the batch — the same figure the audit row stores, and the one that
         matters: a capture is only as trustworthy as its weakest row. */
      confidence: result.rawCapture.confidence,
      /* What the MODEL produced, before either dedup stage removed anything. */
      extracted: incoming.length + result.duplicatesDropped,
      autoSaved: merged.kept.filter((t) => t.reviewStatus === 'auto').length,
      heldForReview: merged.kept.filter((t) => t.reviewStatus === 'pending').length,
      /* Two different dedup findings, deliberately reported separately. `withinCapture` is the
         pipeline dropping a repeat inside one capture; `againstLedger` is the uniqueness rule that the
         production partial index enforces across sources. Merging them into one number would hide
         which mechanism fired. */
      duplicatesWithinCapture: result.duplicatesDropped,
      duplicatesAgainstLedger: merged.duplicatesDropped.length,
      rows: merged.kept,
      duplicates: merged.duplicatesDropped,
    },
  })
}
