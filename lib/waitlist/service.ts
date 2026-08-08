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
  /** Verified sender, e.g. "Spry <hello@spry.app>". */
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

/** The confirmation email body. Plain-text twin included for text-only clients. */
export function confirmationEmail(appUrl?: string): { subject: string; html: string; text: string } {
  const baseUrl = appUrl || process.env.NEXT_PUBLIC_APP_URL || 'https://spry.app'
  const imageUrl = `${baseUrl.replace(/\/$/, '')}/spry-welcome-banner.png`

  const subject = "You're on the Spry waitlist"
  const text = [
    "You're on the list for Spry.",
    '',
    "Spry is a calmer way to see your money — what's coming in, what's going out, and what's worth keeping.",
    '',
    "What to expect:",
    "• Early Access: You'll be among the first invited to try Spry.",
    "• Zero Spam: We will only email you when your invite is ready.",
    "• Personal Finance Reimagined: Built around real life, not guilt.",
    '',
    "We'll email you once when it's ready to try. Nothing else.",
    '',
    '— The Spry team',
  ].join('\n')

  // Inline styles only: every major mail client strips <style> blocks, and the
  // hex values here are the DS tokens' resolved Light-mode values, since email
  // has no CSS custom-property support.
  const html = `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>You're on the Spry waitlist</title>
  </head>
  <body style="margin:0;padding:32px 16px;background:#f7f7f8;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;">
    <table role="presentation" cellpadding="0" cellspacing="0" style="max-width:520px;margin:0 auto;background:#ffffff;border:1px solid #e6e6e9;border-radius:20px;overflow:hidden;box-shadow:0 4px 24px rgba(0,0,0,0.06);">
      <!-- Header Banner Image -->
      <tr>
        <td style="padding:0;background:#0a0a0b;text-align:center;">
          <img src="${imageUrl}" alt="Spry Welcome Banner" width="520" style="width:100%;max-width:520px;height:auto;display:block;border-top-left-radius:19px;border-top-right-radius:19px;" />
        </td>
      </tr>

      <!-- Content Area -->
      <tr>
        <td style="padding:32px 32px 28px;">
          <table role="presentation" cellpadding="0" cellspacing="0" style="margin-bottom:12px;">
            <tr>
              <td style="background:#eef3ff;border:1px solid #d9e3ff;border-radius:100px;padding:4px 12px;">
                <span style="font-size:11px;letter-spacing:0.08em;text-transform:uppercase;color:#2e6bff;font-weight:700;display:inline-block;">✦ Welcome to Spry</span>
              </td>
            </tr>
          </table>

          <h1 style="margin:0 0 16px;font-size:26px;line-height:1.2;color:#0a0a0b;font-weight:800;letter-spacing:-0.02em;">
            You&rsquo;re on the list.
          </h1>

          <p style="margin:0 0 20px;font-size:15px;line-height:1.6;color:#45454d;">
            Thank you for joining! Spry is a calmer way to see your money &mdash; what&rsquo;s coming in, what&rsquo;s going out, and what&rsquo;s worth keeping.
          </p>

          <!-- What to expect box -->
          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;background:#f7f7f8;border:1px solid #e6e6e9;border-radius:14px;margin-bottom:24px;">
            <tr>
              <td style="padding:18px 20px;">
                <p style="margin:0 0 10px;font-size:12px;font-weight:700;text-transform:uppercase;letter-spacing:0.05em;color:#6b6b72;">What to expect</p>
                <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;">
                  <tr>
                    <td style="padding:4px 0;vertical-align:top;width:22px;color:#2e6bff;font-size:14px;font-weight:bold;">✓</td>
                    <td style="padding:4px 0;font-size:14px;line-height:1.5;color:#0a0a0b;"><strong>Early Access:</strong> First in line when Spry opens.</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;vertical-align:top;width:22px;color:#2e6bff;font-size:14px;font-weight:bold;">✓</td>
                    <td style="padding:4px 0;font-size:14px;line-height:1.5;color:#0a0a0b;"><strong>Zero Spam:</strong> Only one note when ready. Nothing else.</td>
                  </tr>
                  <tr>
                    <td style="padding:4px 0;vertical-align:top;width:22px;color:#2e6bff;font-size:14px;font-weight:bold;">✓</td>
                    <td style="padding:4px 0;font-size:14px;line-height:1.5;color:#0a0a0b;"><strong>Mindful Finance:</strong> Tools built around human confidence.</td>
                  </tr>
                </table>
              </td>
            </tr>
          </table>

          <p style="margin:0 0 24px;font-size:14px;line-height:1.6;color:#45454d;">
            We&rsquo;re crafting Spry with care and look forward to sharing it with you soon.
          </p>

          <table role="presentation" cellpadding="0" cellspacing="0" style="width:100%;border-top:1px solid #e6e6e9;padding-top:20px;">
            <tr>
              <td>
                <p style="margin:0;font-size:14px;font-weight:600;color:#0a0a0b;">&mdash; The Spry team</p>
              </td>
            </tr>
          </table>
        </td>
      </tr>

      <!-- Footer -->
      <tr>
        <td style="padding:18px 32px;background:#f7f7f8;border-top:1px solid #e6e6e9;text-align:center;">
          <p style="margin:0;font-size:12px;color:#6b6b72;">
            &copy; 2026 Spry &bull; Thoughtful tools for real life
          </p>
        </td>
      </tr>
    </table>
  </body>
</html>`

  return { subject, html, text }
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
