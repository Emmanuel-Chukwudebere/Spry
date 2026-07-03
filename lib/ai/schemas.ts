/**
 * lib/ai/schemas.ts
 *
 * Canonical Zod schema for AI-extracted transactions.
 * The LLM must return JSON matching ExtractedTransactionSchema.
 * All amounts are integer minor units (kobo for NGN, cents for USD, etc.).
 */

import { z } from 'zod'

// ---------------------------------------------------------------------------
// ISO 8601 validator — must match the format AND parse as a real date.
// Accepts: YYYY-MM-DD, YYYY-MM-DDTHH:MM:SS, YYYY-MM-DDTHH:MM:SS±HH:MM,
//          YYYY-MM-DDTHH:MM:SSZ, and variants with fractional seconds.
// Rejects informal strings like "02-JUL-2026 11:26:21".
// ---------------------------------------------------------------------------
const ISO8601_RE =
  /^\d{4}-\d{2}-\d{2}(T\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2}))?$/

const iso8601String = z
  .string()
  .refine(
    (val) => ISO8601_RE.test(val) && !Number.isNaN(Date.parse(val)),
    { message: 'occurred_at must be a valid ISO 8601 date string' },
  )

// ---------------------------------------------------------------------------
// ExtractedTransactionSchema
// ---------------------------------------------------------------------------
export const ExtractedTransactionSchema = z.object({
  /** credit = money in; debit = money out */
  direction: z.enum(['credit', 'debit']),

  /**
   * Transaction amount in minor units (kobo for NGN).
   * Must be a positive integer — direction encodes sign.
   */
  amount_cents: z
    .number()
    .int('amount_cents must be an integer')
    .positive('amount_cents must be positive'),

  /**
   * ISO 4217 currency code, 3-letter uppercase.
   * Defaults to NGN when the source text shows no currency.
   */
  currency: z
    .string()
    .length(3, 'currency must be a 3-letter ISO 4217 code')
    .regex(/^[A-Z]{3}$/, 'currency must be 3 uppercase letters')
    .default('NGN'),

  /**
   * When the transaction occurred.
   * ISO 8601 string; include timezone offset when known (+01:00 for WAT).
   */
  occurred_at: iso8601String,

  /**
   * Account balance after the transaction in minor units, if shown.
   * Null when the source text does not include a balance figure.
   */
  balance_after_cents: z.number().int().nullable(),

  /**
   * Name/identifier of the other party (vendor, sender, recipient).
   * Null when not determinable from the source.
   */
  counterparty: z.string().nullable(),

  /** Ingestion channel this extraction originated from */
  channel: z.enum(['manual', 'nl', 'voice', 'receipt', 'sms', 'whatsapp']),

  /**
   * Bank/payment-system reference extracted from the source
   * (session ID, bank transaction ref).  Used for cross-source dedup.
   * Null when absent.
   */
  external_ref: z.string().nullable(),

  /**
   * Payment rail or bank descriptor code extracted verbatim from the source
   * (e.g. 'NEFT', 'FIP', 'CEVA', 'OPY', 'CPY', 'NIP', 'CPWInward').
   * Null when absent.
   */
  rail_or_code: z.string().nullable(),

  /**
   * Suggested category NAME (e.g. 'transport', 'bank_fee').
   * Must be chosen from the categories list provided in the prompt, or null.
   * Final mapping to a category_id is the application's responsibility.
   */
  category: z.string().nullable(),

  /**
   * LLM's best guess: is this a transfer between the user's own accounts?
   * The authoritative decision is made by the account-registry (R4).
   */
  is_self_transfer: z.boolean(),

  /**
   * Extraction confidence score: 0 = total uncertainty, 1 = certain.
   * Prefer honest low confidence over hallucination.
   */
  confidence: z
    .number()
    .min(0, 'confidence must be >= 0')
    .max(1, 'confidence must be <= 1'),

  /**
   * Free-text notes: what was uncertain, what was inferred, what was ignored.
   * Required — empty string if nothing to note.
   */
  notes: z.string(),
})

export type ExtractedTransaction = z.infer<typeof ExtractedTransactionSchema>

// ---------------------------------------------------------------------------
// Batch schema — for multi-transaction inputs (voice "spent X and sent Y")
// ---------------------------------------------------------------------------
export const ExtractedBatchSchema = z.object({
  transactions: z.array(ExtractedTransactionSchema),
})

export type ExtractedBatch = z.infer<typeof ExtractedBatchSchema>
