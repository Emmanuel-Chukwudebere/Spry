/**
 * lib/ingest/email.ts — the inbound-email capture logic.
 *
 * Split from the route file so it is unit-testable with no server, no DB and no
 * network: every collaborator is injected via `deps`, mirroring `lib/ingest/http.ts`
 * and `lib/waitlist/*`.
 *
 * ── HOW THIS DIFFERS FROM EVERY OTHER CAPTURE CHANNEL ────────────────────────
 * The other channels (`text`, `receipt`, `voice`) run behind a session cookie:
 * `getUser()` establishes who is capturing, and RLS does the rest. Email has NO
 * session. The request arrives from a Cloudflare Worker on behalf of someone who
 * merely sent an email, so this route must:
 *
 *   1. authenticate the WORKER (a shared secret) — the route is public otherwise;
 *   2. resolve the recipient ALIAS to a user, using the service role because
 *      there is no session for RLS to scope;
 *   3. decide whether the SENDER is trusted, holding the capture for review if not.
 *
 * That third step exists because the alias is a bearer secret. It stops an attacker
 * writing into someone ELSE's ledger, but it cannot stop a leaked alias — so a
 * first message from an unrecognised sender is stored and held, never silently
 * trusted. See docs/Email-Capture-and-Onboarding.md §1.3.
 *
 * ── WHY THE SERVICE ROLE IS SAFE HERE ────────────────────────────────────────
 * Using it means RLS is bypassed, so every query below is explicitly scoped by the
 * `userId` resolved from the alias — the alias lookup is the ONLY query that runs
 * unscoped, and it is an exact match on a unique indexed column. Nothing in this
 * file takes a user id from the request body.
 */

import type { IngestChannel, IngestResult, PipelineDeps, RawCapture } from './pipeline'
import { ingest as defaultIngest } from './pipeline'
import type { IngestContextData } from '@/lib/db/queries'
import { lockedPdfMessage, lockedPdfNudge } from './locked-pdf'

// ---------------------------------------------------------------------------
// Wire format — must match workers/email-inbound/src/index.ts
// ---------------------------------------------------------------------------

export interface InboundAttachment {
  filename: string
  mimeType: string
  sizeBytes: number
  /** True when the Worker detected an encrypted PDF. */
  encrypted: boolean
  contentBase64: string | null
}

export interface InboundEmail {
  /** Local part of the recipient alias. The identity. */
  alias: string
  /** Envelope sender, normalised. For the allowlist only — never for routing. */
  from: string
  subject: string
  messageId: string | null
  text: string
  /** Raw `Authentication-Results` header, for the SPF/DKIM/DMARC check. */
  authResults: string | null
  attachments: InboundAttachment[]
}

/** Outcome. Discriminated so the route maps codes to statuses in one place. */
export type InboundResult =
  | { ok: true; outcome: 'captured'; rawCaptureId: string; autoSaved: number; pending: number }
  | { ok: true; outcome: 'held_pending_sender'; rawCaptureId: string }
  /**
   * `guidance` is NOT optional, and that is the point of #63. The outcome used to carry only
   * the filenames, and nothing downstream consumed it — so a forwarded statement produced no
   * reply at all, which is the silent decline. Making the copy part of the result means a
   * caller cannot handle this case without having something to say, and the wording lives in
   * one place instead of being reinvented per channel.
   */
  | {
      ok: true
      outcome: 'locked'
      rawCaptureId: string
      lockedFiles: string[]
      /**
       * Carried so the route can DELIVER the guidance into this user's coach thread. Resolved
       * here from the recipient alias — the route must never re-derive it, and must never take it
       * from the request body: the recipient address is the only authenticated identity in an
       * inbound email, and the From header is trivially spoofed.
       */
      userId: string
      guidance: { message: string; nudge: ReturnType<typeof lockedPdfNudge> }
    }
  | { ok: true; outcome: 'duplicate' }
  | { ok: false; error: 'unknown_alias' | 'blocked_sender' | 'invalid_payload' | 'server_error' }

// ---------------------------------------------------------------------------
// Injected collaborators
// ---------------------------------------------------------------------------

export interface EmailIngestStore {
  /** Alias → user. The one intentionally unscoped query. Null when unknown. */
  findUserByAlias: (alias: string) => Promise<{ userId: string; timezone?: string } | null>
  /** Existing sender row, if any. */
  getSender: (
    userId: string,
    email: string,
  ) => Promise<{ status: 'pending' | 'trusted' | 'blocked' } | null>
  /** Upsert a sender, bumping its message count. */
  recordSender: (
    userId: string,
    email: string,
    status: 'pending' | 'trusted' | 'blocked',
  ) => Promise<void>
  /** True when this (user, messageId) has already been captured. */
  hasMessage: (userId: string, messageId: string) => Promise<boolean>
  /**
   * Append-only audit row, for the paths where NO pipeline run happens (held,
   * locked, failed). Returns its id.
   */
  insertRawCapture: (row: {
    userId: string
    channel: IngestChannel
    rawText: string
    status: 'processed' | 'held_pending_sender' | 'locked' | 'failed'
    messageId: string | null
    fromEmail: string
    attachmentCount: number
  }) => Promise<string>
  /**
   * Persist a completed pipeline run.
   *
   * Wraps `persistIngest`, which already inserts its own `raw_captures` row and
   * the auto-saved transactions together. Calling `insertRawCapture` as well on
   * this path would write TWO audit rows for one message — so the email-specific
   * columns are patched onto the row `persistIngest` created rather than
   * re-implementing its transaction logic (its `insertTransaction` and
   * `toTransactionRow` helpers are module-private, and exporting them just to
   * duplicate the sequence would be worse).
   */
  persistRun: (
    userId: string,
    result: IngestResult,
    emailMeta: {
      status: 'processed' | 'locked'
      messageId: string | null
      fromEmail: string
      attachmentCount: number
    },
  ) => Promise<{ savedIds: string[]; rawCaptureId: string }>
  /** Accounts, categories, timezone — the pipeline's context. */
  getContext: (userId: string) => Promise<IngestContextData>
}

export interface EmailIngestDeps {
  store: EmailIngestStore
  ingest?: typeof defaultIngest
  pipelineDeps?: PipelineDeps
  now?: () => Date
}

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

const ALIAS_RE = /^u-[a-f0-9]{12,}$/
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MAX_TEXT = 100_000

export function validateInbound(value: unknown): InboundEmail | null {
  if (!value || typeof value !== 'object') return null
  const v = value as Record<string, unknown>

  if (typeof v.alias !== 'string' || !ALIAS_RE.test(v.alias)) return null

  /**
   * NORMALISE BEFORE VALIDATING.
   *
   * Validating the raw value rejected `"  Ada@Example.COM  "` outright, because
   * `EMAIL_RE` is anchored and surrounding whitespace fails it — so a padded
   * address (which a forwarding chain can easily produce) looked malformed instead
   * of being cleaned up. Caught by a test; the order is the fix.
   */
  if (typeof v.from !== 'string') return null
  const from = v.from.trim().toLowerCase()
  if (!EMAIL_RE.test(from)) return null

  if (typeof v.text !== 'string') return null
  if (v.text.length > MAX_TEXT) return null

  const attachments: InboundAttachment[] = Array.isArray(v.attachments)
    ? v.attachments
        .filter((a): a is Record<string, unknown> => Boolean(a) && typeof a === 'object')
        .map((a) => ({
          filename: typeof a.filename === 'string' ? a.filename.slice(0, 255) : 'attachment',
          mimeType: typeof a.mimeType === 'string' ? a.mimeType : 'application/octet-stream',
          sizeBytes: typeof a.sizeBytes === 'number' ? a.sizeBytes : 0,
          encrypted: a.encrypted === true,
          contentBase64: typeof a.contentBase64 === 'string' ? a.contentBase64 : null,
        }))
    : []

  return {
    alias: v.alias,
    from,
    subject: typeof v.subject === 'string' ? v.subject.slice(0, 500) : '',
    messageId: typeof v.messageId === 'string' && v.messageId.length > 0 ? v.messageId : null,
    text: v.text,
    authResults: typeof v.authResults === 'string' ? v.authResults : null,
    attachments,
  }
}

/**
 * Did the message pass its own domain's SPF/DKIM/DMARC?
 *
 * Returns false only on an explicit failure. A FORWARDED bank mail legitimately
 * fails SPF — the forwarder is not the bank — which is exactly why a failure routes
 * to review rather than rejection. Absence of the header is not a failure either;
 * it means the check did not run, and inventing a verdict from silence would hold
 * every message from a provider that omits it.
 */
export function authPassed(authResults: string | null): boolean {
  if (!authResults) return true
  const s = authResults.toLowerCase()
  if (s.includes('dmarc=fail') || s.includes('dmarc=reject')) return false
  // SPF alone failing is expected on a forward, so it is NOT treated as failure.
  if (s.includes('dkim=fail') && s.includes('spf=fail')) return false
  return true
}

/** Today in the user's timezone, matching lib/ingest/http.ts. */
function todayInTimezone(now: Date, timeZone: string): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

/**
 * The text handed to the extractor.
 *
 * The subject is prepended because bank alerts routinely put the amount there
 * ("Debit Alert: NGN4,200.00"), and a forwarded message's body sometimes carries
 * only the quoted original. Losing the subject would lose the transaction.
 */
export function extractionText(email: InboundEmail): string {
  const subject = email.subject.trim()
  const body = email.text.trim()
  if (!subject) return body
  if (!body) return subject
  return `${subject}\n\n${body}`
}

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

export async function handleInboundEmail(
  payload: unknown,
  deps: EmailIngestDeps,
): Promise<InboundResult> {
  const { store, ingest = defaultIngest, pipelineDeps, now = () => new Date() } = deps

  const email = validateInbound(payload)
  if (!email) return { ok: false, error: 'invalid_payload' }

  // --- 1. Alias → user. The identity, from the RECIPIENT, never the From. ---
  const user = await store.findUserByAlias(email.alias)
  if (!user) return { ok: false, error: 'unknown_alias' }

  // --- 2. Idempotency. Providers retry; a retry must not re-post. ---
  if (email.messageId && (await store.hasMessage(user.userId, email.messageId))) {
    return { ok: true, outcome: 'duplicate' }
  }

  // --- 3. Sender trust. ---
  const sender = await store.getSender(user.userId, email.from)
  if (sender?.status === 'blocked') {
    // Recorded, then dropped. Nothing is written to the ledger.
    await store.recordSender(user.userId, email.from, 'blocked')
    return { ok: false, error: 'blocked_sender' }
  }

  const trusted = sender?.status === 'trusted' && authPassed(email.authResults)
  await store.recordSender(user.userId, email.from, sender?.status ?? 'pending')

  const lockedFiles = email.attachments.filter((a) => a.encrypted).map((a) => a.filename)
  const rawText = extractionText(email)

  /**
   * Untrusted sender → capture but HOLD.
   *
   * The row is written first so nothing the user forwarded is lost while they
   * decide. Approving the sender is what releases it.
   */
  if (!trusted) {
    const rawCaptureId = await store.insertRawCapture({
      userId: user.userId,
      channel: 'email',
      rawText,
      status: 'held_pending_sender',
      messageId: email.messageId,
      fromEmail: email.from,
      attachmentCount: email.attachments.length,
    })
    return { ok: true, outcome: 'held_pending_sender', rawCaptureId }
  }

  /**
   * Locked-PDF-only message → store and decline, per the product decision that
   * Spry NEVER asks for a statement password. If there is body text alongside it,
   * fall through and extract that: an alert forwarded with a statement attached
   * still carries a readable transaction.
   */
  if (lockedFiles.length > 0 && rawText.trim().length === 0) {
    const rawCaptureId = await store.insertRawCapture({
      userId: user.userId,
      channel: 'email',
      rawText: '',
      status: 'locked',
      messageId: email.messageId,
      fromEmail: email.from,
      attachmentCount: email.attachments.length,
    })
    return {
      ok: true,
      outcome: 'locked',
      rawCaptureId,
      lockedFiles,
      userId: user.userId,
      guidance: {
        message: lockedPdfMessage(lockedFiles),
        nudge: lockedPdfNudge(lockedFiles),
      },
    }
  }

  // --- 4. Run the existing pipeline. Email is just another text channel. ---
  const ctx = await store.getContext(user.userId)
  const today = todayInTimezone(now(), ctx.timezone)

  const raw: RawCapture = { userId: user.userId, channel: 'email', rawText }

  let result: IngestResult
  try {
    result = await ingest(
      raw,
      {
        ownAccounts: ctx.ownAccounts,
        categories: ctx.categories,
        today,
        timezone: ctx.timezone,
        country: ctx.country ?? undefined,
      },
      pipelineDeps,
    )
  } catch {
    /**
     * Extraction failed — a newsletter, a receipt Spry cannot read, an outage.
     * Still write the audit row with `failed`: the append-only log must record
     * that a message arrived, or a user asking "why didn't my alert show up?" has
     * nothing to point at.
     */
    const rawCaptureId = await store.insertRawCapture({
      userId: user.userId,
      channel: 'email',
      rawText,
      status: 'failed',
      messageId: email.messageId,
      fromEmail: email.from,
      attachmentCount: email.attachments.length,
    })
    return { ok: true, outcome: 'captured', rawCaptureId, autoSaved: 0, pending: 0 }
  }

  // One call: it writes the audit row AND the transactions together.
  let persisted: { savedIds: string[]; rawCaptureId: string }
  try {
    persisted = await store.persistRun(user.userId, result, {
      status: lockedFiles.length > 0 ? 'locked' : 'processed',
      messageId: email.messageId,
      fromEmail: email.from,
      attachmentCount: email.attachments.length,
    })
  } catch {
    return { ok: false, error: 'server_error' }
  }

  return {
    ok: true,
    outcome: 'captured',
    rawCaptureId: persisted.rawCaptureId,
    autoSaved: result.autoSaved.length,
    pending: result.pending.length,
  }
}
