/**
 * lib/waitlist/resend.ts — the real Resend wiring for the waitlist seam.
 *
 * Kept separate from service.ts so the logic there stays free of network and env
 * concerns, and so tests never import the SDK.
 *
 * Talks to the Resend REST API directly with `fetch` rather than pulling in the
 * SDK: two endpoints, one auth header, and it works unchanged on the Edge
 * runtime. The SDK would be a dependency for no gain here.
 *
 * Env:
 *   RESEND_API_KEY       — server-only. Required.
 *   RESEND_AUDIENCE_ID   — the audience contacts are added to. Required.
 *   WAITLIST_FROM        — verified sender, e.g. "Spry <hello@spry.app>".
 */

import type {
  AddContact,
  SendConfirmation,
  WaitlistDeps,
} from '@/lib/waitlist/service'

const API = 'https://api.resend.com'
const FALLBACK_FROM = 'Spry <onboarding@resend.dev>'

/** Thrown on any non-2xx from Resend. The message never includes the key. */
class ResendError extends Error {
  constructor(
    readonly status: number,
    readonly endpoint: string,
  ) {
    super(`Resend ${endpoint} responded ${status}`)
    this.name = 'ResendError'
  }
}

function authHeaders(apiKey: string): Record<string, string> {
  return {
    authorization: `Bearer ${apiKey}`,
    'content-type': 'application/json',
  }
}

/** Robust fetch wrapper with retries for transient network issues. */
async function fetchWithRetry(
  url: string,
  options: RequestInit,
  retries = 2,
): Promise<Response> {
  let lastError: unknown
  for (let i = 0; i <= retries; i++) {
    try {
      const controller = new AbortController()
      const timeoutId = setTimeout(() => controller.abort(), 8000)
      const response = await fetch(url, {
        ...options,
        signal: controller.signal,
      })
      clearTimeout(timeoutId)
      return response
    } catch (err) {
      lastError = err
      if (i < retries) {
        await new Promise((r) => setTimeout(r, 400 * (i + 1)))
      }
    }
  }
  throw lastError
}

/**
 * POST /audiences/:id/contacts, preceded by a GET to learn whether the address
 * was already on the list.
 *
 * The GET is not redundant. Resend's POST is an UPSERT that answers `201` with
 * the SAME contact id whether it created the row or matched an existing one —
 * measured against the live API, twice in a row:
 *
 *   attempt 1: 201 {"object":"contact","id":"4b5ca90b-…"}
 *   attempt 2: 201 {"object":"contact","id":"4b5ca90b-…"}   ← identical
 *
 * So the response carries NO signal about novelty, and inferring `created` from
 * the presence of `body.id` is always true. That matters because `created` is
 * what suppresses a second confirmation email — without this check, signing up
 * twice mails you twice, which reads as though the first one failed.
 *
 * `GET /audiences/:id/contacts/:email` answers a clean 404 before the contact
 * exists and 200 after, so it is the honest source for `created`. A GET that
 * fails for any other reason is treated as "unknown, assume existing": the cost
 * of a missed confirmation is far lower than the cost of a duplicate.
 */
export function makeAddContact(apiKey: string): AddContact {
  return async ({ email, audienceId }) => {
    const contactUrl = `${API}/audiences/${audienceId}/contacts/${encodeURIComponent(email)}`

    // --- Was this address already on the list? ---
    let existedBefore = true
    try {
      const lookup = await fetchWithRetry(contactUrl, {
        method: 'GET',
        headers: authHeaders(apiKey),
      })
      if (lookup.status === 404) existedBefore = false
      else if (lookup.ok) existedBefore = true
      // Any other status: leave `true`, i.e. suppress the email rather than
      // risk a duplicate. The add below still runs and still decides the result.
    } catch {
      // Network failure on the lookup alone must not fail the signup.
    }

    const response = await fetchWithRetry(`${API}/audiences/${audienceId}/contacts`, {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify({ email, unsubscribed: false }),
    })

    if (!response.ok) {
      throw new ResendError(response.status, 'contacts.create')
    }

    return { created: !existedBefore }
  }
}

/** POST /emails — the confirmation send with fallback for unverified domains. */
export function makeSendConfirmation(apiKey: string): SendConfirmation {
  return async ({ to, from, subject, html, text }) => {
    let response = await fetchWithRetry(`${API}/emails`, {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    })

    // An unverified sending domain answers 403. Falling back to Resend's shared
    // sender keeps the confirmation arriving while the domain is still pending,
    // and the warning names the fix rather than leaving a silent downgrade.
    if (response.status === 403 && from !== FALLBACK_FROM) {
      console.warn(
        `[Resend] Custom domain in "${from}" is not verified. Falling back to "${FALLBACK_FROM}". Verify your domain at https://resend.com/domains`,
      )
      response = await fetchWithRetry(`${API}/emails`, {
        method: 'POST',
        headers: authHeaders(apiKey),
        body: JSON.stringify({ from: FALLBACK_FROM, to: [to], subject, html, text }),
      })
    }

    if (!response.ok) {
      throw new ResendError(response.status, 'emails.send')
    }
  }
}

/**
 * Assemble the production deps from the environment. Returns null when the
 * required env is missing, so the route can answer `not_configured` instead of
 * throwing at import time — a missing key in preview shouldn't 500 the page.
 *
 * There is deliberately NO mock mode. An earlier version fell back to a
 * console-logging stub in development and swallowed network failures as success,
 * which meant a signup that reached nothing at all still showed the user
 * "you're on the list". A waitlist that lies about having saved an address is
 * worse than one that visibly fails: the addresses are gone and nobody knows.
 * To exercise this locally, set the three real env vars — or set WAITLIST_MOCK
 * and get the honest 503, which is what an unconfigured deploy actually does.
 */
export function waitlistDepsFromEnv(): WaitlistDeps | null {
  const apiKey = process.env.RESEND_API_KEY
  const audienceId = process.env.RESEND_AUDIENCE_ID
  const from = process.env.WAITLIST_FROM

  if (!apiKey || !audienceId || !from) {
    // Named so a 503 in the logs says which var is missing, on any environment.
    const missing = [
      !apiKey && 'RESEND_API_KEY',
      !audienceId && 'RESEND_AUDIENCE_ID',
      !from && 'WAITLIST_FROM',
    ].filter(Boolean)
    console.error(
      `[waitlist] Not configured — missing ${missing.join(', ')}. Signups are being rejected with 503.`,
    )
    return null
  }

  return {
    addContact: makeAddContact(apiKey),
    sendConfirmation: makeSendConfirmation(apiKey),
    config: { audienceId, from },
  }
}

export { ResendError }
