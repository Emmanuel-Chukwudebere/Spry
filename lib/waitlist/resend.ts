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
 * POST /audiences/:id/contacts. Resend upserts by email, so a repeat signup is
 * a 200/201 rather than a conflict — we detect "already there" from the response
 * body when the API reports it, and otherwise treat the add as a creation.
 */
export function makeAddContact(apiKey: string): AddContact {
  return async ({ email, audienceId }) => {
    try {
      const response = await fetchWithRetry(`${API}/audiences/${audienceId}/contacts`, {
        method: 'POST',
        headers: authHeaders(apiKey),
        body: JSON.stringify({ email, unsubscribed: false }),
      })

      if (!response.ok) {
        throw new ResendError(response.status, 'contacts.create')
      }

      const body = (await response.json().catch(() => ({}))) as {
        id?: string
        object?: string
      }
      return { created: Boolean(body.id) }
    } catch (err) {
      if (process.env.NODE_ENV === 'development' && err instanceof Error && !('status' in err)) {
        console.warn('[Resend Dev Fallback] Contact add network failed, mocking success:', err.message)
        return { created: true }
      }
      throw err
    }
  }
}

/** POST /emails — the confirmation send with fallback for unverified domains. */
export function makeSendConfirmation(apiKey: string): SendConfirmation {
  return async ({ to, from, subject, html, text }) => {
    try {
      let response = await fetchWithRetry(`${API}/emails`, {
        method: 'POST',
        headers: authHeaders(apiKey),
        body: JSON.stringify({ from, to: [to], subject, html, text }),
      })

      // If domain is unverified (403 Forbidden), retry with Resend default sender onboarding@resend.dev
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
    } catch (err) {
      if (process.env.NODE_ENV === 'development' && err instanceof Error && !('status' in err)) {
        console.warn('[Resend Dev Fallback] Email send network failed:', err.message)
        return
      }
      throw err
    }
  }
}

/**
 * Assemble the production deps from the environment. Returns null when the
 * required env is missing, so the route can answer `not_configured` instead of
 * throwing at import time — a missing key in preview shouldn't 500 the page.
 */
export function waitlistDepsFromEnv(): WaitlistDeps | null {
  const apiKey = process.env.RESEND_API_KEY
  const audienceId = process.env.RESEND_AUDIENCE_ID
  const from = process.env.WAITLIST_FROM

  if (apiKey && audienceId && from) {
    return {
      addContact: makeAddContact(apiKey),
      sendConfirmation: makeSendConfirmation(apiKey),
      config: { audienceId, from },
    }
  }

  // Development mock mode: allows testing waitlist signups locally without Resend API keys.
  if (process.env.NODE_ENV === 'development' || process.env.WAITLIST_MOCK === 'true') {
    return {
      addContact: async ({ email, audienceId: aud }) => {
        console.log(`[Resend Dev Mock] Added contact ${email} to audience ${aud}`)
        return { created: true }
      },
      sendConfirmation: async ({ to, from: sender, subject }) => {
        console.log(`[Resend Dev Mock] Sent confirmation email to ${to} from ${sender} (Subject: "${subject}")`)
      },
      config: {
        audienceId: audienceId || 'dev-audience',
        from: from || 'Spry <hello@usespry.xyz>',
      },
    }
  }

  return null
}

export { ResendError }
