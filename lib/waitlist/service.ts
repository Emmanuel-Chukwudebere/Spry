/**
 * lib/waitlist/service.ts
 *
 * The coming-soon waitlist. Framework-thin and network-thin: every collaborator
 * (the Resend contact-add call, the confirmation send, the clock) is INJECTED via
 * `deps`, so the logic is unit-testable with no live API key and no HTTP.
 *
 * FLOW per signup:
 *   1. normalise + validate the email       → invalid_email on a bad address.
 *   2. add the contact to the Resend audience (idempotent — a repeat signup is a
 *      success, not an error; Resend upserts by email).
 *   3. send the confirmation email.
 *
 * DESIGN NOTES:
 *   - A confirmation-send failure does NOT fail the request. The user is on the
 *     list either way, and telling them "something went wrong" would invite a
 *     duplicate signup for a problem that is ours, not theirs. It's surfaced as
 *     `confirmationSent: false` for logging.
 *   - The audience add is the load-bearing step; only that can fail the call.
 *   - Errors never echo provider text to the client (it can contain the key
 *     prefix and internal ids). Callers map the code to friendly copy.
 */

/** Outcome of a waitlist signup attempt. */
export type WaitlistResult =
  | {
      ok: true
      /** false when the confirmation email failed but the signup succeeded. */
      confirmationSent: boolean
      /** true when this address was already on the list. */
      alreadySubscribed: boolean
    }
  | { ok: false; error: 'invalid_email' | 'provider_error' | 'not_configured' }

/** Adds (or upserts) a contact in the audience. Injected; wraps Resend. */
export type AddContact = (args: {
  email: string
  audienceId: string
}) => Promise<{ created: boolean }>

/** Sends the confirmation email. Injected; wraps Resend. */
export type SendConfirmation = (args: {
  to: string
  from: string
  subject: string
  html: string
  text: string
}) => Promise<void>

export interface WaitlistConfig {
  /** Resend audience the contact is added to. */
  audienceId: string
  /** Verified sender, e.g. "Spry <hello@usespry.xyz>". */
  from: string
}

export interface WaitlistDeps {
  addContact: AddContact
  sendConfirmation: SendConfirmation
  config: WaitlistConfig
}

/**
 * Practical email validation: one @, no whitespace, a dot in the domain, and a
 * length cap. Deliberately NOT an RFC-5322 regex — those accept addresses no
 * mail provider will deliver to and reject ones they will. The real test is
 * whether the confirmation arrives.
 */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/
const MAX_EMAIL_LEN = 254 // RFC 5321 practical maximum.

export function isValidEmail(value: string): boolean {
  return value.length <= MAX_EMAIL_LEN && EMAIL_RE.test(value)
}

/** Trim and lowercase, so "  Ada@Example.COM " and "ada@example.com" are one. */
export function normalizeEmail(value: string): string {
  return value.trim().toLowerCase()
}

/**
 * The confirmation email.
 *
 * VOICE (docs/Brand-Language.md): Spry is a money coach, not a newsletter. So
 * this is written in Spry's own first person — "I'll show you", not "the Spry
 * team is excited to announce" — and it says what Spry DOES, concretely, in the
 * grow-wealth vocabulary (keep, grow, forward). No "we're thrilled", no feature
 * bullets dressed as benefits, no fake urgency, no emoji: this is the first
 * thing Spry ever says to someone, and it should sound like the coach they just
 * signed up for.
 *
 * The three lines below the fold are the three real capture paths (forward a
 * bank alert · snap a receipt · say it out loud), because THAT is the promise
 * that makes the product different — not "early access" and "zero spam", which
 * every waitlist email claims.
 *
 * BUILD NOTES:
 *   - `preheader` is the inbox preview line. Without one, clients scrape the
 *     first visible text, which is the logo alt. Hidden with the belt-and-braces
 *     trio (display:none + zero font-size + opacity) that survives Gmail.
 *   - Inline styles only: every major client strips <style> blocks.
 *   - The hex values are the DS tokens' resolved LIGHT-mode values (verified
 *     against app/globals.css), since email has no custom-property support.
 *   - Tables, not flex/grid: Outlook's Word engine renders neither.
 */
export function confirmationEmail(appUrl?: string): {
  subject: string
  html: string
  text: string
  preheader: string
} {
  // `www`, the host that answers 200 — the apex 308-redirects to it. This URL is
  // the src of the logo IMAGE in the email, and mail clients are the least
  // forgiving redirect followers of all: several refuse to load a remote image
  // that redirects, which would leave the confirmation with a broken logo.
  const baseUrl = (
    appUrl ||
    process.env.NEXT_PUBLIC_APP_URL ||
    'https://www.usespry.xyz'
  ).replace(/\/$/, '')
  const logoUrl = `${baseUrl}/brand/spry-wordmark-light.png`

  // Names the outcome, not the transaction. "You're on the list" is the receipt;
  // "when I'm ready" is the promise, in Spry's voice.
  const subject = "You're in — I'll come find you"
  const preheader =
    "One email when Spry opens. Then I'll help you keep more of what you earn."

  const text = [
    "You're on the list.",
    '',
    "I'm Spry — your money coach. When I open, here's what we do together:",
    '',
    "Forward a bank alert, snap a receipt, or just say it out loud. I sort it.",
    "No spreadsheets. No logging every naira by hand.",
    '',
    "Then I show you what's actually happening: what you kept this month, what's",
    "quietly leaking, and what's worth putting to work. Money back in your pocket,",
    'named in figures.',
    '',
    "That's it for now. One email when it's your turn — nothing in between.",
    '',
    '— Spry',
    baseUrl,
  ].join('\n')

  /** One capture path. `rule` draws the divider on all but the last. */
  const path = (title: string, body: string, rule: boolean) => `
                  <tr>
                    <td style="padding:${rule ? '0 0 14px' : '0'};${rule ? 'border-bottom:1px solid #e6e6e9;' : ''}">
                      <p style="margin:0 0 3px;font-size:15px;line-height:1.4;color:#0a0a0b;font-weight:600;">${title}</p>
                      <p style="margin:0;font-size:14px;line-height:1.5;color:#45454d;">${body}</p>
                    </td>
                  </tr>
                  ${rule ? '<tr><td style="height:14px;line-height:14px;font-size:0;">&nbsp;</td></tr>' : ''}`

  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <meta name="color-scheme" content="light">
    <meta name="supported-color-schemes" content="light">
    <title>${subject}</title>
  </head>
  <body style="margin:0;padding:32px 16px;background:#f7f7f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;-webkit-font-smoothing:antialiased;">
    <!-- Inbox preview line. Hidden three ways because each client defeats a different one. -->
    <div style="display:none;font-size:0;line-height:0;max-height:0;max-width:0;opacity:0;overflow:hidden;mso-hide:all;">
      ${preheader}
    </div>

    <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e6e6e9;border-radius:20px;overflow:hidden;">
      <tr>
        <td style="padding:28px 32px 0;">
          <img src="${logoUrl}" alt="Spry" height="28" style="height:28px;width:auto;display:block;border:0;" />
        </td>
      </tr>

      <tr>
        <td style="padding:24px 32px 8px;">
          <h1 style="margin:0 0 12px;font-size:28px;line-height:1.15;color:#0a0a0b;font-weight:800;letter-spacing:-0.02em;">
            You&rsquo;re on the list.
          </h1>

          <p style="margin:0 0 24px;font-size:16px;line-height:1.6;color:#45454d;">
            I&rsquo;m Spry &mdash; your money coach. Here&rsquo;s what we&rsquo;ll do together.
          </p>

          <table role="presentation" cellpadding="0" cellspacing="0" border="0" style="width:100%;">
            ${path(
              'You never log a thing',
              'Forward a bank alert, snap a receipt, or say it out loud. I sort it from there.',
              true,
            )}
            ${path(
              'You see what you kept',
              'Not what you &ldquo;overspent&rdquo;. What stayed in your pocket, and what&rsquo;s quietly leaking out.',
              true,
            )}
            ${path(
              'You get the next move',
              'Money worth putting to work, tax worth claiming back &mdash; named in figures, before it&rsquo;s urgent.',
              false,
            )}
          </table>
        </td>
      </tr>

      <tr>
        <td style="padding:28px 32px 32px;">
          <p style="margin:0 0 4px;font-size:15px;line-height:1.6;color:#45454d;">
            That&rsquo;s it for now. One email when it&rsquo;s your turn &mdash; nothing in between.
          </p>
          <p style="margin:16px 0 0;font-size:15px;font-weight:600;color:#0a0a0b;">&mdash; Spry</p>
        </td>
      </tr>

      <tr>
        <td style="padding:18px 32px;background:#f7f7f8;border-top:1px solid #e6e6e9;">
          <p style="margin:0;font-size:12px;line-height:1.5;color:#6b6b72;">
            You&rsquo;re getting this because you joined the waitlist at
            <a href="${baseUrl}" style="color:#2e6bff;text-decoration:none;">usespry.xyz</a>.
            Not you? Ignore this and you&rsquo;ll hear nothing more.
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject, html, text, preheader }
}

/**
 * Join the waitlist. Returns a discriminated result rather than throwing, so the
 * route layer maps codes to status + copy in one place.
 */
export async function joinWaitlist(
  rawEmail: unknown,
  deps: WaitlistDeps,
): Promise<WaitlistResult> {
  if (typeof rawEmail !== 'string') {
    return { ok: false, error: 'invalid_email' }
  }

  const email = normalizeEmail(rawEmail)
  if (!isValidEmail(email)) {
    return { ok: false, error: 'invalid_email' }
  }

  // --- The load-bearing step: get them onto the list. ---
  let created: boolean
  try {
    const result = await deps.addContact({
      email,
      audienceId: deps.config.audienceId,
    })
    created = result.created
  } catch {
    // Never surface provider error text — it can carry key prefixes and ids.
    return { ok: false, error: 'provider_error' }
  }

  // --- Best-effort confirmation. A failure here must not fail the signup. ---
  let confirmationSent = true
  if (created) {
    const { subject, html, text } = confirmationEmail()
    try {
      await deps.sendConfirmation({
        to: email,
        from: deps.config.from,
        subject,
        html,
        text,
      })
    } catch {
      confirmationSent = false
    }
  } else {
    // Already subscribed — don't re-send. A second "you're on the list!" reads
    // like the first one didn't work.
    confirmationSent = false
  }

  return { ok: true, confirmationSent, alreadySubscribed: !created }
}
