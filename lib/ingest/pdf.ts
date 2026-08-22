/**
 * lib/ingest/pdf.ts — is this PDF password-protected?
 *
 * Mirrors `isEncryptedPdf` in workers/email-inbound/src/index.ts. Duplicated rather than shared
 * because the Worker is a separate bundle with its own deploy, and giving it a dependency on the
 * app's `lib/` to save twelve lines would couple two things that ship independently. The pair is
 * kept honest by the test that runs the same fixtures through both shapes.
 *
 * ── WHY THIS MATTERS MORE THAN IT LOOKS ──────────────────────────────────────
 * The product decision is that Spry NEVER asks for a statement password. So detection is not a
 * convenience — it is what lets the app say something useful instead of failing silently on a file it
 * was always going to be unable to read. See lib/ingest/locked-pdf.ts for what it says.
 *
 * The check is a byte scan, not a parse. A PDF's trailer carries an `/Encrypt` reference when the
 * document is protected, and the trailer lives at the END of the file — so the tail is checked first
 * and cheaply. The head is checked too, because linearised PDFs put a copy of the trailer up front.
 *
 * It is a HEURISTIC, and deliberately biased: a false positive tells someone their readable statement
 * is locked, which is annoying; a false negative sends an unreadable file down the extraction path
 * to fail with no explanation, which is the silent decline this whole seam exists to prevent.
 */

/** How much of each end to scan. A trailer is small; 4 KB is generous. */
const SCAN_BYTES = 4096

export function isPdf(mimeType: string, filename: string): boolean {
  return mimeType === 'application/pdf' || filename.toLowerCase().endsWith('.pdf')
}

/**
 * True when the bytes look like a password-protected PDF.
 *
 * Non-PDF input returns false rather than throwing: the caller passes whatever the user picked, and
 * "this JPEG is not an encrypted PDF" is a correct answer, not an error.
 */
export function isEncryptedPdf(
  bytes: Uint8Array,
  mimeType: string,
  filename: string,
): boolean {
  if (!isPdf(mimeType, filename)) return false
  if (bytes.length === 0) return false

  /* `latin1`, not `utf8`. A PDF is binary, and decoding arbitrary bytes as UTF-8 replaces invalid
     sequences with U+FFFD — which can eat the very ASCII marker being looked for if it happens to sit
     next to a malformed sequence. Latin-1 maps every byte to exactly one character. */
  const decoder = new TextDecoder('latin1')

  const tailStart = Math.max(0, bytes.length - SCAN_BYTES)
  if (decoder.decode(bytes.subarray(tailStart)).includes('/Encrypt')) return true

  return decoder.decode(bytes.subarray(0, Math.min(bytes.length, SCAN_BYTES))).includes('/Encrypt')
}

/** Decode base64 to bytes without assuming a browser or a Node global beyond Buffer/atob. */
export function base64ToBytes(base64: string): Uint8Array {
  /* Strips a data-URL prefix if one survived the client. A caller sending
     "data:application/pdf;base64,JVBER..." is a mistake worth absorbing rather than a file worth
     rejecting — the payload after the comma is exactly what is wanted. */
  const comma = base64.indexOf(',')
  const payload = base64.startsWith('data:') && comma > 0 ? base64.slice(comma + 1) : base64
  return Uint8Array.from(Buffer.from(payload, 'base64'))
}
