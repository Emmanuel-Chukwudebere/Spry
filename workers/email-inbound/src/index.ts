/**
 * workers/email-inbound — Cloudflare Email Worker for Spry's forwarding capture.
 *
 * A user forwards their bank mail to an unguessable per-user address
 * (`u-7f3a9c2e4b1d@in.usespry.xyz`). Cloudflare Email Routing hands the raw
 * message to this Worker, which parses the MIME, extracts what the pipeline needs,
 * and POSTs it to `/api/ingest/email` on the Next app.
 *
 * ── WHY A WORKER AND NOT RESEND'S INBOUND WEBHOOK ────────────────────────────
 * Resend was the original plan and would have handed us a pre-parsed payload.
 * It is not available: the Spry Resend account allows ONE domain, and enabling
 * receiving on that domain demands the MX record on the apex — which would replace
 * Cloudflare's MX and take `hello@usespry.xyz` down, the sender the waitlist
 * confirmation uses. Tested and reverted; see docs/Email-Capture-and-Onboarding.md
 * §1.1. Cloudflare Email Routing is already on the apex, free, and supports the
 * per-address rules an alias scheme needs. The cost is that we parse MIME
 * ourselves, which is what `postal-mime` is for.
 *
 * ── WHAT THIS WORKER DELIBERATELY DOES NOT DO ────────────────────────────────
 * It does not talk to the database, resolve the alias to a user, or decide whether
 * a sender is trusted. All of that lives behind `/api/ingest/email`, where the
 * request-scoped Supabase client and RLS apply.
 *
 * That split matters: this Worker is reachable by anyone who can send an email to
 * the domain, so it holds NO database credential. The only secret it carries is a
 * shared token proving to the app that a request came from here rather than from
 * the open internet. A compromised Worker leaks the ability to submit captures —
 * not the ability to read anyone's ledger.
 */
import PostalMime, { type Email } from 'postal-mime'

export interface Env {
  /** e.g. https://www.usespry.xyz — the app that owns the pipeline. */
  APP_URL: string
  /**
   * Shared secret, sent as `x-spry-inbound-secret`. The app rejects any request
   * without it, so the ingest route is not an open endpoint. Set with
   * `wrangler secret put INBOUND_SECRET` — never in wrangler.jsonc.
   */
  INBOUND_SECRET: string
  /** The inbound domain, e.g. in.usespry.xyz. Guards against cross-domain mail. */
  INBOUND_DOMAIN: string
}

/**
 * Caps. An Email Worker has finite CPU and the app has a body limit, so oversized
 * mail is rejected at the edge rather than half-processed.
 *
 * 25 MB matches what most providers accept for an attachment-bearing message; a
 * bank statement PDF is far below it. Text is capped separately because the
 * extractor's prompt is what actually has to hold it.
 */
const MAX_RAW_BYTES = 25 * 1024 * 1024
const MAX_TEXT_CHARS = 100_000
const MAX_ATTACHMENTS = 10
const MAX_ATTACHMENT_BYTES = 10 * 1024 * 1024

/** What we forward to the app. Deliberately small and explicit. */
interface InboundPayload {
  /** Local part of the recipient alias — the identity. */
  alias: string
  /** Envelope sender, normalised. Used for the allowlist, NEVER for routing. */
  from: string
  subject: string
  /** RFC 5322 Message-ID — the app's idempotency key. */
  messageId: string | null
  /** Plain text, preferred over HTML for extraction. */
  text: string
  /** SPF/DKIM/DMARC verdict, verbatim, for the app to weigh. */
  authResults: string | null
  attachments: {
    filename: string
    mimeType: string
    sizeBytes: number
    /** True when a PDF is encrypted. Spry never asks for the password. */
    encrypted: boolean
    contentBase64: string | null
  }[]
}

/**
 * Extract the local part of the alias from the envelope recipient.
 *
 * Returns null when the address is not on our inbound domain. A message can reach
 * this Worker only via a routing rule, but checking the domain anyway costs
 * nothing and keeps the Worker correct if the rules are ever widened.
 */
function aliasFromRecipient(to: string, domain: string): string | null {
  const at = to.lastIndexOf('@')
  if (at === -1) return null

  const local = to.slice(0, at).trim().toLowerCase()
  const host = to.slice(at + 1).trim().toLowerCase()

  if (host !== domain.toLowerCase()) return null

  /**
   * Strip a plus-suffix. `u-abc+statements@…` must resolve to `u-abc`, because
   * users will invent sub-addresses to organise their own forwarding rules and
   * would silently lose the mail otherwise.
   */
  const plus = local.indexOf('+')
  const base = plus === -1 ? local : local.slice(0, plus)

  // Same shape the DB CHECK enforces. Reject early rather than round-trip.
  return /^u-[a-f0-9]{12,}$/.test(base) ? base : null
}

/**
 * Detect an encrypted PDF from its bytes.
 *
 * A PDF's trailer carries an `/Encrypt` reference when the document is protected,
 * and that is readable WITHOUT the password — so we can tell the user which file
 * is locked without ever attempting to open it. Per the product decision, Spry
 * never asks for a statement password: that secret is derived from date-of-birth
 * or account digits at Nigerian banks, making it PII and a banking credential.
 *
 * Scans the tail first, where the trailer lives, then falls back to a bounded head
 * scan for linearised files.
 */
function isEncryptedPdf(bytes: Uint8Array, mimeType: string, filename: string): boolean {
  const looksPdf =
    mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')
  if (!looksPdf) return false

  const decoder = new TextDecoder('latin1')
  const tailStart = Math.max(0, bytes.length - 4096)
  if (decoder.decode(bytes.subarray(tailStart)).includes('/Encrypt')) return true
  return decoder.decode(bytes.subarray(0, Math.min(bytes.length, 4096))).includes('/Encrypt')
}

/** Base64 without blowing the stack on a multi-MB attachment. */
function toBase64(bytes: Uint8Array): string {
  let binary = ''
  const CHUNK = 0x8000 // 32k — String.fromCharCode(...) throws on very large spreads
  for (let i = 0; i < bytes.length; i += CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + CHUNK))
  }
  return btoa(binary)
}

function normaliseAttachmentContent(content: unknown): Uint8Array {
  if (content instanceof Uint8Array) return content
  if (content instanceof ArrayBuffer) return new Uint8Array(content)
  if (typeof content === 'string') return new TextEncoder().encode(content)
  return new Uint8Array()
}

function buildPayload(alias: string, message: ForwardableEmailMessage, email: Email): InboundPayload {
  const attachments: InboundPayload['attachments'] = []

  for (const att of (email.attachments ?? []).slice(0, MAX_ATTACHMENTS)) {
    const bytes = normaliseAttachmentContent(att.content)
    const filename = att.filename ?? 'attachment'
    const mimeType = att.mimeType ?? 'application/octet-stream'
    const encrypted = isEncryptedPdf(bytes, mimeType, filename)

    attachments.push({
      filename,
      mimeType,
      sizeBytes: bytes.length,
      encrypted,
      /**
       * Content is omitted for oversized files AND for encrypted ones. There is no
       * reason to ship the bytes of a document we have already decided not to
       * open — the app only needs to know it arrived and that it is locked.
       */
      contentBase64:
        encrypted || bytes.length === 0 || bytes.length > MAX_ATTACHMENT_BYTES
          ? null
          : toBase64(bytes),
    })
  }

  /**
   * Prefer text/plain. A forwarded bank alert's HTML part is wrapped in the
   * forwarder's own template — quoted headers, signatures, tracking pixels — which
   * is noise the extractor would have to see past. The plain part is closer to
   * what the bank actually sent.
   */
  const body = (email.text ?? '').trim() || stripHtml(email.html ?? '')

  return {
    alias,
    from: (message.from ?? '').trim().toLowerCase(),
    subject: (email.subject ?? message.headers.get('subject') ?? '').slice(0, 500),
    messageId: email.messageId ?? message.headers.get('message-id') ?? null,
    text: body.slice(0, MAX_TEXT_CHARS),
    authResults: message.headers.get('authentication-results'),
    attachments,
  }
}

/** Crude tag strip, used only when there is no text/plain part. */
function stripHtml(html: string): string {
  return html
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/(p|div|tr|li|h[1-6])>/gi, '\n')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ')
    .replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<')
    .replace(/&gt;/gi, '>')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
}

export default {
  async email(message: ForwardableEmailMessage, env: Env, ctx: ExecutionContext): Promise<void> {
    const alias = aliasFromRecipient(message.to, env.INBOUND_DOMAIN)

    /**
     * Unknown alias → REJECT at SMTP, do not silently drop.
     *
     * A rejection bounces, so a user who mistypes their own alias learns the mail
     * did not arrive. Dropping it would look like Spry lost their statement, which
     * is the worse failure for a money app. The reason string is deliberately
     * generic — it must not reveal whether a given alias exists.
     */
    if (!alias) {
      message.setReject('Address not recognised')
      return
    }

    if (message.rawSize > MAX_RAW_BYTES) {
      message.setReject('Message too large')
      return
    }

    let email: Email
    try {
      email = await PostalMime.parse(message.raw)
    } catch {
      // Unparseable MIME is our problem, not the sender's, but there is nothing to
      // forward. Reject so it bounces rather than vanishing.
      message.setReject('Could not read that message')
      return
    }

    const payload = buildPayload(alias, message, email)

    /**
     * Deliver in `waitUntil`. The SMTP transaction should not wait on our app: a
     * slow ingest would hold the connection open and risk the sending server
     * retrying, which produces duplicate deliveries of the same Message-ID. The
     * app is idempotent on that key, but not provoking the retry is better.
     */
    ctx.waitUntil(deliver(payload, env))
  },
} satisfies ExportedHandler<Env>

async function deliver(payload: InboundPayload, env: Env): Promise<void> {
  const url = new URL('/api/ingest/email', env.APP_URL).toString()

  // One retry on a transient failure. More than that risks amplifying a bad
  // deploy; the sending server's own retry is the backstop beyond this.
  for (let attempt = 0; attempt < 2; attempt++) {
    try {
      const response = await fetch(url, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          'x-spry-inbound-secret': env.INBOUND_SECRET,
        },
        body: JSON.stringify(payload),
      })

      if (response.ok) return

      // 4xx is a decision (unknown alias, blocked sender) — retrying will not
      // change it. Only 5xx is worth a second attempt.
      if (response.status < 500) {
        console.warn(`[inbound] app rejected: ${response.status}`)
        return
      }
      console.warn(`[inbound] app error ${response.status}, attempt ${attempt + 1}`)
    } catch (error) {
      console.warn(`[inbound] delivery failed, attempt ${attempt + 1}:`, String(error))
    }
  }
}
