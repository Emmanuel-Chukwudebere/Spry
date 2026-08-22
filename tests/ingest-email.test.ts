/**
 * tests/ingest-email.test.ts
 *
 * Inbound email capture — the logic in lib/ingest/email.ts. NO network, NO DB.
 *
 * The security properties are the point of most of these cases:
 *   • the RECIPIENT alias is the identity; the From header never routes;
 *   • an unrecognised sender is HELD, not trusted;
 *   • a webhook retry is idempotent on Message-ID;
 *   • a locked PDF is recorded and declined — never a password prompt.
 */

import { describe, it, expect, vi } from 'vitest'

import {
  handleInboundEmail,
  validateInbound,
  authPassed,
  extractionText,
  type EmailIngestStore,
  type InboundEmail,
} from '@/lib/ingest/email'
import type { IngestResult } from '@/lib/ingest/pipeline'
import { classifyRecipient } from '../workers/email-inbound/src/recipient'

// ---------------------------------------------------------------------------
// Fixtures
// ---------------------------------------------------------------------------

const ALIAS = 'u-7f3a9c2e4b1d'
const USER = 'user-1'

function payload(over: Partial<InboundEmail> = {}): Record<string, unknown> {
  return {
    alias: ALIAS,
    from: 'ada@example.com',
    subject: 'Debit Alert: NGN4,200.00',
    messageId: '<abc@bank.example>',
    text: 'Debit Alert: NGN4,200.00 UBER BV. Bal: NGN482,050',
    authResults: 'spf=pass dkim=pass dmarc=pass',
    attachments: [],
    ...over,
  }
}

/** A pipeline result with one auto-saved transaction. */
function ingestResult(): IngestResult {
  return {
    autoSaved: [{ id: 't1' } as never],
    pending: [],
    duplicatesDropped: [],
    rawCapture: { channel: 'email', rawText: 'x' } as never,
  } as unknown as IngestResult
}

interface StoreOptions {
  alias?: string | null
  senderStatus?: 'pending' | 'trusted' | 'blocked' | null
  seenMessage?: boolean
  ingestThrows?: boolean
  persistThrows?: boolean
}

function makeStore(opts: StoreOptions = {}) {
  const captures: Parameters<EmailIngestStore['insertRawCapture']>[0][] = []
  const runs: { status: string; messageId: string | null }[] = []
  const senders: { email: string; status: string }[] = []

  const store: EmailIngestStore = {
    findUserByAlias: vi.fn(async (a: string) =>
      opts.alias === null ? null : a === (opts.alias ?? ALIAS) ? { userId: USER } : null,
    ),
    getSender: vi.fn(async () =>
      opts.senderStatus === undefined || opts.senderStatus === null
        ? null
        : { status: opts.senderStatus },
    ),
    recordSender: vi.fn(async (_u, email, status) => {
      senders.push({ email, status })
    }),
    hasMessage: vi.fn(async () => Boolean(opts.seenMessage)),
    insertRawCapture: vi.fn(async (row) => {
      captures.push(row)
      return `rc-${captures.length}`
    }),
    persistRun: vi.fn(async (_u, _r, meta) => {
      if (opts.persistThrows) throw new Error('db down')
      runs.push({ status: meta.status, messageId: meta.messageId })
      return { savedIds: ['t1'], rawCaptureId: 'rc-run' }
    }),
    getContext: vi.fn(async () => ({
      ownAccounts: [],
      categories: [{ id: 'c1', name: 'Transport' }],
      timezone: 'Africa/Lagos',
      country: 'NG',
    })),
  }

  const ingest = vi.fn(async () => {
    if (opts.ingestThrows) throw new Error('extractor failed')
    return ingestResult()
  })

  return { store, ingest, captures, runs, senders }
}

// ---------------------------------------------------------------------------
// Recipient routing (the Worker's edge)
//
// These exist because Email Routing has NO wildcard matcher — only `literal` and
// `all` — so the ZONE CATCH-ALL points at the Worker. That means apex mail reaches
// it too, and the catch-all it replaced was `drop`. Getting this wrong turns every
// typo and spam probe sent to usespry.xyz into a bounce.
// ---------------------------------------------------------------------------

const INBOUND_DOMAIN = 'in.usespry.xyz'

describe('classifyRecipient', () => {
  it('accepts a well-formed alias on the inbound subdomain', () => {
    expect(classifyRecipient(`${ALIAS}@${INBOUND_DOMAIN}`, INBOUND_DOMAIN)).toEqual({
      kind: 'alias',
      alias: ALIAS,
    })
  })

  it('is case- and whitespace-insensitive', () => {
    expect(classifyRecipient(` U-7F3A9C2E4B1D@IN.USESPRY.XYZ `, INBOUND_DOMAIN)).toEqual({
      kind: 'alias',
      alias: ALIAS,
    })
  })

  it('strips a plus-suffix so a user sub-address still resolves', () => {
    expect(classifyRecipient(`${ALIAS}+statements@${INBOUND_DOMAIN}`, INBOUND_DOMAIN)).toEqual({
      kind: 'alias',
      alias: ALIAS,
    })
  })

  it('DROPS apex mail silently — it must not start bouncing', () => {
    // The catch-all this Worker replaces was `drop`. Every typo and spam probe to
    // the apex now arrives here; rejecting would bounce all of it.
    for (const to of [
      'hello@usespry.xyz',
      'ifno@usespry.xyz',
      'random@usespry.xyz',
      'u-7f3a9c2e4b1d@usespry.xyz', // right shape, WRONG host
      'someone@example.com',
      'not-an-address',
    ]) {
      expect(classifyRecipient(to, INBOUND_DOMAIN), to).toEqual({ kind: 'drop' })
    }
  })

  it('REJECTS a malformed alias on the inbound subdomain, so a typo bounces', () => {
    // Here a bounce is right: the user meant to reach Spry and got the alias
    // wrong, and silence would look like Spry lost their statement.
    for (const local of ['u-1', 'u-abc', 'admin', 'u-ZZZZZZZZZZZZ', 'u-7f3a9c2e4b1']) {
      expect(classifyRecipient(`${local}@${INBOUND_DOMAIN}`, INBOUND_DOMAIN), local).toEqual({
        kind: 'reject',
      })
    }
  })

  it('does not treat a lookalike host as ours', () => {
    // lastIndexOf('@') + exact host compare: no suffix matching.
    for (const host of ['evil-in.usespry.xyz', 'in.usespry.xyz.evil.com', 'in.usespry.xy']) {
      expect(classifyRecipient(`${ALIAS}@${host}`, INBOUND_DOMAIN), host).toEqual({ kind: 'drop' })
    }
  })
})

// ---------------------------------------------------------------------------
// Validation
// ---------------------------------------------------------------------------

describe('validateInbound', () => {
  it('accepts a well-formed payload', () => {
    expect(validateInbound(payload())?.alias).toBe(ALIAS)
  })

  it('rejects a weak or malformed alias', () => {
    // Guessability is the whole security property of the alias.
    for (const alias of ['u-1', 'u-abc', 'admin', '', 'u-ZZZZZZZZZZZZ', 'u-7f3a9c2e4b1']) {
      expect(validateInbound(payload({ alias } as never)), alias).toBeNull()
    }
  })

  it('rejects a malformed sender', () => {
    for (const from of ['', 'nope', 'a@b', '@example.com']) {
      expect(validateInbound(payload({ from } as never)), from).toBeNull()
    }
  })

  it('normalises the sender to lowercase', () => {
    expect(validateInbound(payload({ from: '  Ada@Example.COM  ' } as never))?.from).toBe(
      'ada@example.com',
    )
  })

  it('rejects text beyond the cap', () => {
    expect(validateInbound(payload({ text: 'x'.repeat(100_001) } as never))).toBeNull()
  })

  it('survives a hostile attachments field', () => {
    for (const attachments of [null, 'nope', 42, [null, 'x']]) {
      const out = validateInbound(payload({ attachments } as never))
      expect(out?.attachments).toEqual([])
    }
  })
})

describe('authPassed', () => {
  it('passes when the header is absent — absence is not a failure', () => {
    // Inventing a verdict from silence would hold every message from a provider
    // that omits the header.
    expect(authPassed(null)).toBe(true)
  })

  it('passes an SPF-only failure, because a FORWARD legitimately breaks SPF', () => {
    // The forwarder is not the bank. This is the central reason auth gates review
    // rather than rejection.
    expect(authPassed('spf=fail dkim=pass dmarc=pass')).toBe(true)
  })

  it('fails on an explicit DMARC failure', () => {
    expect(authPassed('spf=fail dkim=fail dmarc=fail')).toBe(false)
    expect(authPassed('dmarc=reject')).toBe(false)
  })
})

describe('extractionText', () => {
  it('prepends the subject, where bank alerts put the amount', () => {
    const out = extractionText({
      subject: 'Debit Alert: NGN4,200.00',
      text: 'Bal: NGN482,050',
    } as InboundEmail)
    expect(out).toBe('Debit Alert: NGN4,200.00\n\nBal: NGN482,050')
  })

  it('handles either part being empty', () => {
    expect(extractionText({ subject: 'S', text: '' } as InboundEmail)).toBe('S')
    expect(extractionText({ subject: '', text: 'B' } as InboundEmail)).toBe('B')
  })
})

// ---------------------------------------------------------------------------
// Handler
// ---------------------------------------------------------------------------

describe('handleInboundEmail', () => {
  it('captures a trusted sender through the pipeline', async () => {
    const { store, ingest, runs } = makeStore({ senderStatus: 'trusted' })

    const result = await handleInboundEmail(payload(), { store, ingest })

    expect(result).toMatchObject({ ok: true, outcome: 'captured', autoSaved: 1 })
    expect(ingest).toHaveBeenCalledOnce()
    expect(runs[0].status).toBe('processed')
  })

  it('404s an unknown alias without touching anything else', async () => {
    const { store, ingest } = makeStore({ alias: null })

    const result = await handleInboundEmail(payload(), { store, ingest })

    expect(result).toEqual({ ok: false, error: 'unknown_alias' })
    expect(store.getSender).not.toHaveBeenCalled()
    expect(ingest).not.toHaveBeenCalled()
  })

  it('HOLDS a first message from an unrecognised sender', async () => {
    // The alias is a bearer secret: it stops writing into someone else's ledger,
    // but it cannot stop a leaked alias. So an unknown sender is captured and held.
    const { store, ingest, captures } = makeStore({ senderStatus: null })

    const result = await handleInboundEmail(payload(), { store, ingest })

    expect(result).toMatchObject({ ok: true, outcome: 'held_pending_sender' })
    expect(captures[0].status).toBe('held_pending_sender')
    // Nothing reaches the ledger.
    expect(ingest).not.toHaveBeenCalled()
    expect(store.persistRun).not.toHaveBeenCalled()
  })

  it('holds a pending sender too, not just an unseen one', async () => {
    const { store, ingest } = makeStore({ senderStatus: 'pending' })
    const result = await handleInboundEmail(payload(), { store, ingest })
    expect(result).toMatchObject({ outcome: 'held_pending_sender' })
    expect(ingest).not.toHaveBeenCalled()
  })

  it('drops a blocked sender and writes nothing', async () => {
    const { store, ingest, captures } = makeStore({ senderStatus: 'blocked' })

    const result = await handleInboundEmail(payload(), { store, ingest })

    expect(result).toEqual({ ok: false, error: 'blocked_sender' })
    expect(captures).toHaveLength(0)
    expect(ingest).not.toHaveBeenCalled()
  })

  it('holds a trusted sender whose message FAILS DMARC', async () => {
    // Trust is per-sender, but a spoofed message from a trusted address must not
    // ride that trust.
    const { store, ingest } = makeStore({ senderStatus: 'trusted' })

    const result = await handleInboundEmail(
      payload({ authResults: 'dmarc=fail' } as never),
      { store, ingest },
    )

    expect(result).toMatchObject({ outcome: 'held_pending_sender' })
    expect(ingest).not.toHaveBeenCalled()
  })

  it('is idempotent on Message-ID — a webhook retry does not re-post', async () => {
    // Without this, a provider retry re-posts every transaction in the message.
    const { store, ingest } = makeStore({ senderStatus: 'trusted', seenMessage: true })

    const result = await handleInboundEmail(payload(), { store, ingest })

    expect(result).toEqual({ ok: true, outcome: 'duplicate' })
    expect(ingest).not.toHaveBeenCalled()
    expect(store.insertRawCapture).not.toHaveBeenCalled()
  })

  it('records a locked PDF and declines it, with NO password path', async () => {
    const { store, ingest, captures } = makeStore({ senderStatus: 'trusted' })

    const result = await handleInboundEmail(
      payload({
        text: '',
        subject: '',
        attachments: [
          { filename: 'statement.pdf', mimeType: 'application/pdf', sizeBytes: 900, encrypted: true, contentBase64: null },
        ],
      } as never),
      { store, ingest },
    )

    expect(result).toMatchObject({ ok: true, outcome: 'locked', lockedFiles: ['statement.pdf'] })
    // Stored, so nothing of the user's is lost…
    expect(captures[0].status).toBe('locked')
    // …and never extracted.
    expect(ingest).not.toHaveBeenCalled()
  })

  it('still extracts body text when a locked PDF is merely attached', async () => {
    // An alert forwarded WITH a statement attached still carries a readable txn.
    const { store, ingest, runs } = makeStore({ senderStatus: 'trusted' })

    const result = await handleInboundEmail(
      payload({
        attachments: [
          { filename: 's.pdf', mimeType: 'application/pdf', sizeBytes: 900, encrypted: true, contentBase64: null },
        ],
      } as never),
      { store, ingest },
    )

    expect(result).toMatchObject({ outcome: 'captured' })
    expect(ingest).toHaveBeenCalledOnce()
    expect(runs[0].status).toBe('locked')
  })

  it('records a FAILED capture when extraction throws', async () => {
    // The append-only log must show the message arrived, or "why didn't my alert
    // show up?" has nothing to point at.
    const { store, ingest, captures } = makeStore({ senderStatus: 'trusted', ingestThrows: true })

    const result = await handleInboundEmail(payload(), { store, ingest })

    expect(result).toMatchObject({ ok: true, outcome: 'captured', autoSaved: 0 })
    expect(captures[0].status).toBe('failed')
  })

  it('reports server_error when persistence fails', async () => {
    const { store, ingest } = makeStore({ senderStatus: 'trusted', persistThrows: true })
    const result = await handleInboundEmail(payload(), { store, ingest })
    expect(result).toEqual({ ok: false, error: 'server_error' })
  })

  it('rejects an invalid payload before any store call', async () => {
    const { store, ingest } = makeStore()
    const result = await handleInboundEmail({ alias: 'nope' }, { store, ingest })
    expect(result).toEqual({ ok: false, error: 'invalid_payload' })
    expect(store.findUserByAlias).not.toHaveBeenCalled()
  })

  it('never routes by the From header', async () => {
    // The identity comes from the RECIPIENT alias. A hostile From must not change
    // which user the capture lands on.
    const { store, ingest } = makeStore({ senderStatus: 'trusted' })

    await handleInboundEmail(payload({ from: 'attacker@evil.example' } as never), {
      store,
      ingest,
    })

    expect(store.findUserByAlias).toHaveBeenCalledWith(ALIAS)
    // The From is recorded for the allowlist, never used to resolve a user.
    expect(store.findUserByAlias).not.toHaveBeenCalledWith(
      expect.stringContaining('attacker'),
    )
  })
})
