/**
 * tests/waitlist.test.ts
 *
 * Waitlist signup — service + route logic. NO network, NO Resend key.
 *
 * Two layers under test:
 *   1. joinWaitlist(email, deps) — validation, normalisation, the idempotent
 *      audience add, and the rule that a confirmation-send failure must NOT fail
 *      the signup.
 *   2. handleWaitlistSignup(request, deps) — status mapping (200/400/429/502/503),
 *      the per-IP limiter, and that provider error text never reaches the client.
 */

import { describe, it, expect, vi, afterEach } from 'vitest'
import {
  joinWaitlist,
  isValidEmail,
  normalizeEmail,
  confirmationEmail,
  type WaitlistDeps,
} from '@/lib/waitlist/service'
import {
  handleWaitlistSignup,
  inMemoryRateLimit,
  type WaitlistRouteDeps,
} from '@/lib/waitlist/http'
import { makeAddContact, waitlistDepsFromEnv } from '@/lib/waitlist/resend'

// ---------------------------------------------------------------------------
// Fakes
// ---------------------------------------------------------------------------

interface FakeOptions {
  /** false ⇒ the address was already on the list. */
  created?: boolean
  /** Reject the audience add. */
  addThrows?: boolean
  /** Reject the confirmation send. */
  sendThrows?: boolean
}

function makeDeps(opts: FakeOptions = {}) {
  const added: { email: string; audienceId: string }[] = []
  const sent: { to: string; subject: string }[] = []

  const deps: WaitlistDeps = {
    addContact: vi.fn(async ({ email, audienceId }) => {
      if (opts.addThrows) throw new Error('resend exploded: key re_abc123')
      added.push({ email, audienceId })
      return { created: opts.created ?? true }
    }),
    sendConfirmation: vi.fn(async ({ to, subject }) => {
      if (opts.sendThrows) throw new Error('smtp down')
      sent.push({ to, subject })
    }),
    config: { audienceId: 'aud-1', from: 'Spry <hello@usespry.xyz>' },
  }

  return { deps, added, sent }
}

function postRequest(body: unknown, ip = '203.0.113.1'): Request {
  return new Request('https://usespry.xyz/api/waitlist', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-forwarded-for': ip },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  })
}

/** Route deps that always allow, so status mapping is tested in isolation. */
function routeDeps(
  deps: WaitlistDeps | null,
  overrides: Partial<WaitlistRouteDeps> = {},
): WaitlistRouteDeps {
  return {
    getDeps: () => deps,
    rateLimit: () => ({ ok: true }),
    ...overrides,
  }
}

// ---------------------------------------------------------------------------
// Validation helpers
// ---------------------------------------------------------------------------

describe('email validation', () => {
  it('accepts ordinary addresses', () => {
    expect(isValidEmail('ada@example.com')).toBe(true)
    expect(isValidEmail('ada.lovelace+spry@sub.example.co.uk')).toBe(true)
  })

  it('rejects malformed addresses', () => {
    for (const bad of [
      '',
      'ada',
      'ada@',
      '@example.com',
      'ada@example',
      'ada @example.com',
      'ada@exam ple.com',
      'a@b.c', // single-char TLD
    ]) {
      expect(isValidEmail(bad), bad).toBe(false)
    }
  })

  it('rejects addresses over the RFC 5321 practical maximum', () => {
    const long = `${'a'.repeat(250)}@example.com`
    expect(long.length).toBeGreaterThan(254)
    expect(isValidEmail(long)).toBe(false)
  })

  it('normalises case and surrounding whitespace', () => {
    expect(normalizeEmail('  Ada@Example.COM ')).toBe('ada@example.com')
  })
})

describe('confirmationEmail', () => {
  it('ships an html and a plain-text twin', () => {
    const { subject, html, text } = confirmationEmail()
    expect(subject.length).toBeGreaterThan(0)
    // Under ~60 chars or inboxes truncate it.
    expect(subject.length).toBeLessThanOrEqual(60)
    expect(html).toContain('<html')
    expect(text).not.toContain('<')
    expect(text.length).toBeGreaterThan(0)
  })

  it('carries a preheader, and puts it in the html', () => {
    // Without one, clients scrape the first visible text — which is the logo's
    // alt attribute, i.e. "Spry".
    const { preheader, html } = confirmationEmail()
    expect(preheader.length).toBeGreaterThan(0)
    expect(html).toContain(preheader)
  })

  it('builds every link and the logo from the given base url', () => {
    const { html } = confirmationEmail('https://staging.example.com/')
    expect(html).toContain('https://staging.example.com/brand/spry-wordmark-light.png')
    // The trailing slash must not survive into a doubled path.
    expect(html).not.toContain('example.com//')
  })

  it('says why the recipient is getting it', () => {
    // Not a legal unsubscribe (this is transactional), but a one-off waitlist
    // note still has to explain itself or it reads as cold outreach.
    const { html } = confirmationEmail()
    expect(html).toMatch(/because you joined/i)
  })

  it('uses no email-hostile layout css', () => {
    // Outlook's Word rendering engine supports neither, and a silent collapse
    // there is invisible from a browser preview.
    const { html } = confirmationEmail()
    expect(html).not.toMatch(/display:\s*flex/i)
    expect(html).not.toMatch(/display:\s*grid/i)
  })
})

// ---------------------------------------------------------------------------
// Service
// ---------------------------------------------------------------------------

describe('joinWaitlist', () => {
  it('adds the contact and sends the confirmation', async () => {
    const { deps, added, sent } = makeDeps()

    const result = await joinWaitlist('ada@example.com', deps)

    expect(result).toEqual({
      ok: true,
      confirmationSent: true,
      alreadySubscribed: false,
    })
    expect(added).toEqual([{ email: 'ada@example.com', audienceId: 'aud-1' }])
    expect(sent).toHaveLength(1)
    expect(sent[0].to).toBe('ada@example.com')
  })

  it('normalises the address before adding it', async () => {
    const { deps, added } = makeDeps()

    await joinWaitlist('  Ada@Example.COM ', deps)

    expect(added[0].email).toBe('ada@example.com')
  })

  it('rejects an invalid address without calling the provider', async () => {
    const { deps, added, sent } = makeDeps()

    const result = await joinWaitlist('not-an-email', deps)

    expect(result).toEqual({ ok: false, error: 'invalid_email' })
    expect(added).toHaveLength(0)
    expect(sent).toHaveLength(0)
  })

  it('rejects a non-string payload', async () => {
    const { deps } = makeDeps()

    for (const bad of [undefined, null, 42, {}, ['a@b.co']]) {
      expect(await joinWaitlist(bad, deps)).toEqual({
        ok: false,
        error: 'invalid_email',
      })
    }
  })

  it('treats a repeat signup as success and does not re-send', async () => {
    const { deps, sent } = makeDeps({ created: false })

    const result = await joinWaitlist('ada@example.com', deps)

    expect(result).toEqual({
      ok: true,
      confirmationSent: false,
      alreadySubscribed: true,
    })
    // A second "you're on the list!" reads like the first one failed.
    expect(sent).toHaveLength(0)
  })

  it('still succeeds when the confirmation email fails', async () => {
    const { deps, added } = makeDeps({ sendThrows: true })

    const result = await joinWaitlist('ada@example.com', deps)

    // The user IS on the list — failing the request would invite a duplicate
    // signup for a problem that is ours.
    expect(result).toEqual({
      ok: true,
      confirmationSent: false,
      alreadySubscribed: false,
    })
    expect(added).toHaveLength(1)
  })

  it('fails when the audience add fails, without leaking provider text', async () => {
    const { deps } = makeDeps({ addThrows: true })

    const result = await joinWaitlist('ada@example.com', deps)

    expect(result).toEqual({ ok: false, error: 'provider_error' })
    expect(JSON.stringify(result)).not.toContain('re_abc123')
  })
})

// ---------------------------------------------------------------------------
// Route
// ---------------------------------------------------------------------------

describe('handleWaitlistSignup', () => {
  it('200s a valid signup', async () => {
    const { deps, added } = makeDeps()

    const response = await handleWaitlistSignup(
      postRequest({ email: 'ada@example.com' }),
      routeDeps(deps),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      ok: true,
      alreadySubscribed: false,
    })
    expect(added).toHaveLength(1)
  })

  it('reports an already-subscribed address as success', async () => {
    const { deps } = makeDeps({ created: false })

    const response = await handleWaitlistSignup(
      postRequest({ email: 'ada@example.com' }),
      routeDeps(deps),
    )

    expect(response.status).toBe(200)
    await expect(response.json()).resolves.toEqual({
      ok: true,
      alreadySubscribed: true,
    })
  })

  it('400s an invalid address', async () => {
    const { deps, added } = makeDeps()

    const response = await handleWaitlistSignup(
      postRequest({ email: 'nope' }),
      routeDeps(deps),
    )

    expect(response.status).toBe(400)
    const body = await response.json()
    expect(body.error).toBe('invalid_email')
    expect(added).toHaveLength(0)
  })

  it('400s an unparseable body', async () => {
    const { deps } = makeDeps()

    const response = await handleWaitlistSignup(
      postRequest('{not json'),
      routeDeps(deps),
    )

    expect(response.status).toBe(400)
  })

  it('503s when Resend is not configured', async () => {
    const response = await handleWaitlistSignup(
      postRequest({ email: 'ada@example.com' }),
      routeDeps(null),
    )

    expect(response.status).toBe(503)
    const body = await response.json()
    expect(body.error).toBe('not_configured')
  })

  it('502s a provider failure with a generic message', async () => {
    const { deps } = makeDeps({ addThrows: true })

    const response = await handleWaitlistSignup(
      postRequest({ email: 'ada@example.com' }),
      routeDeps(deps),
    )

    expect(response.status).toBe(502)
    const raw = await response.text()
    expect(JSON.parse(raw).error).toBe('provider_error')
    expect(raw).not.toContain('re_abc123')
  })

  it('429s when the limiter rejects, and includes retryAfter', async () => {
    const { deps, added } = makeDeps()

    const response = await handleWaitlistSignup(
      postRequest({ email: 'ada@example.com' }),
      routeDeps(deps, { rateLimit: () => ({ ok: false, retryAfter: 900 }) }),
    )

    expect(response.status).toBe(429)
    const body = await response.json()
    expect(body.error).toBe('rate_limited')
    expect(body.retryAfter).toBe(900)
    // Rejected before the provider is touched.
    expect(added).toHaveLength(0)
  })
})

// ---------------------------------------------------------------------------
// Resend adapter — the layer where the duplicate-signup bug lived
// ---------------------------------------------------------------------------

describe('makeAddContact', () => {
  const realFetch = globalThis.fetch
  afterEach(() => {
    globalThis.fetch = realFetch
  })

  /** Fakes the two calls the adapter makes: the lookup GET, then the add POST. */
  function stubFetch(lookupStatus: number) {
    const calls: { url: string; method: string }[] = []
    globalThis.fetch = vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
      const href = String(url)
      const method = init?.method ?? 'GET'
      calls.push({ url: href, method })

      if (method === 'GET') {
        return new Response(
          lookupStatus === 404 ? '{"name":"not_found"}' : '{"object":"contact"}',
          { status: lookupStatus },
        )
      }
      // Resend's POST is an upsert: 201 with the same id either way.
      return new Response('{"object":"contact","id":"contact-1"}', { status: 201 })
    }) as typeof fetch
    return calls
  }

  it('reports created for an address that was NOT on the list', async () => {
    stubFetch(404)
    const add = makeAddContact('re_test')

    await expect(add({ email: 'new@example.com', audienceId: 'aud-1' })).resolves.toEqual({
      created: true,
    })
  })

  it('reports NOT created for an address already on the list', async () => {
    // The regression this guards: Resend answers the POST with 201 and the same
    // contact id whether it created the row or matched an existing one, so
    // inferring `created` from the response body always said "new" — and every
    // repeat signup got a second confirmation email.
    stubFetch(200)
    const add = makeAddContact('re_test')

    await expect(add({ email: 'old@example.com', audienceId: 'aud-1' })).resolves.toEqual({
      created: false,
    })
  })

  it('still posts the add even when the address already exists', async () => {
    const calls = stubFetch(200)
    await makeAddContact('re_test')({ email: 'old@example.com', audienceId: 'aud-1' })

    // The add is what un-unsubscribes someone who left and came back.
    expect(calls.filter((c) => c.method === 'POST')).toHaveLength(1)
  })

  it('url-encodes the address in the lookup path', async () => {
    const calls = stubFetch(404)
    await makeAddContact('re_test')({
      email: 'ada+spry@example.com',
      audienceId: 'aud-1',
    })

    // A raw "+" in a path segment is a real address that would 404 wrongly.
    const lookup = calls.find((c) => c.method === 'GET')
    expect(lookup?.url).toContain('ada%2Bspry%40example.com')
  })

  it('assumes existing when the lookup fails, rather than risking a duplicate', async () => {
    globalThis.fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET') throw new Error('network down')
      return new Response('{"id":"contact-1"}', { status: 201 })
    }) as typeof fetch

    // A missed confirmation costs less than mailing someone twice.
    await expect(
      makeAddContact('re_test')({ email: 'x@example.com', audienceId: 'aud-1' }),
    ).resolves.toEqual({ created: false })
  })

  it('throws when the add itself fails', async () => {
    globalThis.fetch = vi.fn(async (_url: unknown, init?: RequestInit) => {
      if ((init?.method ?? 'GET') === 'GET') return new Response('{}', { status: 404 })
      return new Response('{"message":"nope"}', { status: 422 })
    }) as typeof fetch

    await expect(
      makeAddContact('re_test')({ email: 'x@example.com', audienceId: 'aud-1' }),
    ).rejects.toThrow(/422/)
  })
})

describe('waitlistDepsFromEnv', () => {
  const saved = { ...process.env }
  afterEach(() => {
    process.env = { ...saved }
  })

  it('returns null when any required var is missing', () => {
    // No mock mode: a signup that reaches nothing must NOT report success.
    for (const missing of ['RESEND_API_KEY', 'RESEND_AUDIENCE_ID', 'WAITLIST_FROM']) {
      process.env.RESEND_API_KEY = 're_x'
      process.env.RESEND_AUDIENCE_ID = 'aud-1'
      process.env.WAITLIST_FROM = 'Spry <hello@usespry.xyz>'
      delete process.env[missing]

      expect(waitlistDepsFromEnv(), missing).toBeNull()
    }
  })

  it('builds deps when all three are present', () => {
    process.env.RESEND_API_KEY = 're_x'
    process.env.RESEND_AUDIENCE_ID = 'aud-1'
    process.env.WAITLIST_FROM = 'Spry <hello@usespry.xyz>'

    const deps = waitlistDepsFromEnv()
    expect(deps?.config).toEqual({
      audienceId: 'aud-1',
      from: 'Spry <hello@usespry.xyz>',
    })
  })
})

describe('inMemoryRateLimit', () => {
  it('allows a burst up to the cap, then rejects with a retry hint', () => {
    // A unique key per run keeps this independent of the module-level map.
    const key = `test-${Math.random()}`

    for (let i = 0; i < 5; i++) {
      expect(inMemoryRateLimit(key).ok, `attempt ${i + 1}`).toBe(true)
    }

    const blocked = inMemoryRateLimit(key)
    expect(blocked.ok).toBe(false)
    expect(blocked.retryAfter).toBeGreaterThan(0)
  })

  it('tracks keys independently', () => {
    const a = `test-a-${Math.random()}`
    const b = `test-b-${Math.random()}`

    for (let i = 0; i < 5; i++) inMemoryRateLimit(a)

    expect(inMemoryRateLimit(a).ok).toBe(false)
    expect(inMemoryRateLimit(b).ok).toBe(true)
  })
})
