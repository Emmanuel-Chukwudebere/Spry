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

/**
 * POST /audiences/:id/contacts. Resend upserts by email, so a repeat signup is
 * a 200 rather than a conflict — we detect "already there" from the response
 * body when the API reports it, and otherwise treat the add as a creation.
 */
export function makeAddContact(apiKey: string): AddContact {
  return async ({ email, audienceId }) => {
    const response = await fetch(`${API}/audiences/${audienceId}/contacts`, {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify({ email, unsubscribed: false }),
    })

    if (!response.ok) {
      throw new ResendError(response.status, 'contacts.create')
    }

    // Resend returns the contact object. When the address was already present it
    // still 200s; `object: 'contact'` with no fresh id is the signal available,
    // so fall back to treating an absent id as an existing contact.
    const body = (await response.json().catch(() => ({}))) as {
      id?: string
      object?: string
    }
    return { created: Boolean(body.id) }
  }
}

/** POST /emails — the confirmation send. */
export function makeSendConfirmation(apiKey: string): SendConfirmation {
  return async ({ to, from, subject, html, text }) => {
    const response = await fetch(`${API}/emails`, {
      method: 'POST',
      headers: authHeaders(apiKey),
      body: JSON.stringify({ from, to: [to], subject, html, text }),
    })

    if (!response.ok) {
      throw new ResendError(response.status, 'emails.send')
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
        from: from || 'Spry <hello@spry.app>',
      },
    }
  }

  return null
}

export { ResendError }
