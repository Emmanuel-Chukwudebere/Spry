/**
 * tests/pdf.test.ts — encrypted-PDF detection.
 *
 * The demo page claims a password-protected statement is spotted from its own bytes BEFORE anything
 * is sent to a model. That claim needed executing at least once rather than reasoning about, since it
 * is the strongest thing the upload path does.
 */
import { describe, it, expect } from 'vitest'
import { base64ToBytes, isEncryptedPdf, isPdf } from '@/lib/ingest/pdf'

const bytes = (s: string) => new TextEncoder().encode(s)

/** A protected PDF's trailer carries an /Encrypt reference. */
const LOCKED = bytes(
  '%PDF-1.7\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Size 9/Root 1 0 R/Encrypt 8 0 R>>\n%%EOF',
)
const OPEN = bytes('%PDF-1.7\n1 0 obj<</Type/Catalog>>endobj\ntrailer<</Size 9/Root 1 0 R>>\n%%EOF')

describe('isPdf', () => {
  it('matches on mime type or extension', () => {
    expect(isPdf('application/pdf', 'x')).toBe(true)
    expect(isPdf('', 'Statement_Aug.PDF')).toBe(true)
    expect(isPdf('image/jpeg', 'receipt.jpg')).toBe(false)
  })
})

describe('isEncryptedPdf', () => {
  it('detects /Encrypt in the trailer', () => {
    expect(isEncryptedPdf(LOCKED, 'application/pdf', 'statement.pdf')).toBe(true)
  })

  it('leaves an unprotected PDF alone', () => {
    expect(isEncryptedPdf(OPEN, 'application/pdf', 'statement.pdf')).toBe(false)
  })

  it('finds it in a LINEARISED file, where the trailer is copied to the front', () => {
    const head = bytes('%PDF-1.7\ntrailer<</Encrypt 8 0 R>>\n')
    const padded = new Uint8Array(head.length + 20_000)
    padded.set(head, 0)
    expect(isEncryptedPdf(padded, 'application/pdf', 's.pdf')).toBe(true)
  })

  it('is not fooled by a non-PDF that happens to contain the marker', () => {
    expect(isEncryptedPdf(bytes('/Encrypt'), 'image/jpeg', 'photo.jpg')).toBe(false)
  })

  it('survives real binary — no UTF-8 replacement eating the marker', () => {
    /* Latin-1 decoding matters here: bytes 0x80–0xFF are invalid UTF-8 continuations, and decoding
       them as UTF-8 emits U+FFFD, which can swallow adjacent ASCII. */
    const noise = new Uint8Array(300).fill(0xc3)
    const marker = bytes('/Encrypt 8 0 R')
    const file = new Uint8Array(noise.length + marker.length)
    file.set(noise, 0)
    file.set(marker, noise.length)
    expect(isEncryptedPdf(file, 'application/pdf', 's.pdf')).toBe(true)
  })

  it('empty input is not a locked PDF', () => {
    expect(isEncryptedPdf(new Uint8Array(0), 'application/pdf', 's.pdf')).toBe(false)
  })
})

describe('base64ToBytes', () => {
  it('round-trips, and tolerates a surviving data-URL prefix', () => {
    const b64 = Buffer.from(LOCKED).toString('base64')
    expect(isEncryptedPdf(base64ToBytes(b64), 'application/pdf', 's.pdf')).toBe(true)
    expect(
      isEncryptedPdf(base64ToBytes(`data:application/pdf;base64,${b64}`), 'application/pdf', 's.pdf'),
    ).toBe(true)
  })
})
