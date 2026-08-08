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

import { describe, it, expect, vi } from 'vitest'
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
    expect(subject).toMatch(/waitlist/i)
    expect(html).toContain('<html')
    expect(text).not.toContain('<')
    expect(text.length).toBeGreaterThan(0)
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
