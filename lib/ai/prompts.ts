/**
 * lib/ai/prompts.ts
 *
 * Versioned, country-parameterized system prompt builder for transaction extraction.
 * All Nigeria-specific rail-code knowledge is DATA-DRIVEN (injected via country config),
 * keeping the builder country-agnostic so other countries can slot in later.
 */

// ---------------------------------------------------------------------------
// Version constant — bump when the schema or prompt behaviour changes
// ---------------------------------------------------------------------------
export const EXTRACTION_PROMPT_VERSION = 'v1' as const

// ---------------------------------------------------------------------------
// Country-specific context packs
// ---------------------------------------------------------------------------
interface CountryContext {
  currencyCode: string
  currencyMinorUnit: string
  timezone: string
  railCodes: string
  dateFormats: string
  promoPatterns: string[]
}

const COUNTRY_CONTEXTS: Record<string, CountryContext> = {
  NG: {
    currencyCode: 'NGN',
    currencyMinorUnit: 'kobo (1 NGN = 100 kobo)',
    timezone: '+01:00 (WAT — West Africa Time)',
    railCodes: `
Common Nigerian bank/payment rail codes and what they mean:
- FIP or FIP:MB   = Instant payment (NIBSS Instant Payment, inter-bank)
- NIP             = NIBSS Instant Payment (inter-bank instant transfer)
- NEFT            = Nigeria/NIBSS Electronic Funds Transfer (can also be international wire at some banks)
- CEVA or TRF     = Bank internal/inter-account transfer
- OPY             = Opay (mobile money / fintech)
- CPY             = Card payment charge or fee
- CPWInward       = Inward credit via Interswitch/Unified Payments
- CHARGES or CHG  = Bank service charge / fee
- Dial *xxx#      = Promotional trailer — IGNORE entirely
- Pay with X      = Promotional trailer — IGNORE entirely`,
    dateFormats: `
Supported Nigerian bank date formats (normalise ALL to ISO 8601 with +01:00 when no tz shown):
- DD-MON-YYYY HH:MM:SS      e.g. 02-JUL-2026 11:26:21
- MM/DD/YYYY HH:MM:SS AM/PM e.g. 06/02/2026 06:57:44 PM
- YYYY-MM-DD                standard
- DD/MM/YYYY
Month abbreviations: JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC`,
    promoPatterns: [
      'Dial *',
      'Pay with',
      'get loan',
      'quick airtime',
      'Data purchase',
      'FirstOnline',
      'USSD',
    ],
  },
  /**
   * United Kingdom.
   *
   * Added because without it a GB capture fell through to `DEFAULT_CONTEXT` and every amount with no
   * symbol was read as DOLLARS. That is not a rounding error — a £5 top-up recorded as $5 is a wrong
   * currency in the ledger, and the money engine will then refuse to aggregate it or convert it at
   * the wrong rate.
   *
   * DD/MM/YYYY is listed first and explicitly, because it is the ambiguity that matters here: British
   * statements write 03/09/2026 for the third of September, and an American reading of the same
   * string is off by six months.
   */
  GB: {
    currencyCode: 'GBP',
    currencyMinorUnit: 'pence (1 GBP = 100 pence)',
    timezone: '+00:00 in winter, +01:00 during British Summer Time',
    railCodes: `
Common UK bank/payment rail codes and what they mean:
- FP or FPS        = Faster Payment (inter-bank instant transfer)
- BACS             = Bacs Direct Credit or Direct Debit (batch, 3 working days)
- DD               = Direct Debit (a recurring pull authorised by the payer)
- SO               = Standing Order (a recurring push set up by the payer)
- CHAPS            = Same-day high-value wire
- POS or CPM       = Card payment at a merchant
- ATM or LNK       = Cash withdrawal (LINK network)
- CONTACTLESS      = Contactless card payment
- OD or O/D        = Overdraft interest or fee
- Retailer refs like "TESCO STORES 3291" carry a STORE NUMBER, not an amount — never read it as one.`,
    dateFormats: `
Supported UK bank date formats (normalise ALL to ISO 8601; assume Europe/London when no tz shown):
- DD/MM/YYYY                e.g. 03/09/2026 is 3 SEPTEMBER 2026, never 9 March
- DD MMM YYYY               e.g. 19 Aug 2026
- DD-MM-YYYY
- YYYY-MM-DD                standard
Month abbreviations: Jan Feb Mar Apr May Jun Jul Aug Sep Oct Nov Dec`,
    promoPatterns: [
      'Representative APR',
      'T&Cs apply',
      'Download the app',
      'Refer a friend',
      'FCA',
      'FSCS',
    ],
  },
}

// Default / generic context for unknown countries
const DEFAULT_CONTEXT: CountryContext = {
  currencyCode: 'USD',
  currencyMinorUnit: 'cents (1 USD = 100 cents)',
  timezone: 'UTC (+00:00)',
  railCodes: 'No country-specific rail code glossary loaded.',
  dateFormats:
    'Normalise all dates to ISO 8601 UTC. Supported formats: ISO 8601, MM/DD/YYYY, DD/MM/YYYY.',
  promoPatterns: [],
}

// ---------------------------------------------------------------------------
// Builder
// ---------------------------------------------------------------------------
export interface BuildExtractionSystemPromptOpts {
  /** Today's date — injected for relative-date resolution (e.g. "yesterday") */
  today: string
  /**
   * Names or masked account refs of the user's own accounts.
   * When a counterparty matches one of these, set is_self_transfer = true.
   */
  ownAccounts?: string[]
  /**
   * Allowed category names for the `category` field.
   * The LLM must choose from this list or return null.
   */
  categories?: string[]
  /**
   * ISO country code (default 'NG').
   * Controls rail-code glossary, date formats, timezone, and currency.
   */
  country?: string
}

export function buildExtractionSystemPrompt(
  opts: BuildExtractionSystemPromptOpts,
): string {
  const { today, ownAccounts = [], categories = [], country = 'NG' } = opts
  const ctx = COUNTRY_CONTEXTS[country] ?? DEFAULT_CONTEXT

  const ownAccountsSection =
    ownAccounts.length > 0
      ? `
## Self-Transfer Detection
The user's own accounts are listed below. If the counterparty in the transaction matches any of these
names or account references (case-insensitive, partial match acceptable), set is_self_transfer = true.
Own accounts:
${ownAccounts.map((a) => `  - ${a}`).join('\n')}
If none match or you are uncertain, set is_self_transfer = false.`
      : `
## Self-Transfer Detection
No own-account list provided. Default is_self_transfer = false unless the description clearly indicates
a transfer between the same person's accounts.`

  const categoriesSection =
    categories.length > 0
      ? `
## Categories
You MUST set the "category" field to one of the following names (exact match, case-sensitive), or null
if none fit:
${categories.map((c) => `  - ${c}`).join('\n')}`
      : `
## Categories
No category list provided. Set "category" to null.`

  return `You are a transaction-extraction engine. Extract financial transaction data from the input and
return ONLY a strict JSON object — no markdown, no commentary, no extra keys.

## Output Schema (strict JSON, version ${EXTRACTION_PROMPT_VERSION})
{
  "direction":          "credit" | "debit",
  "amount_cents":       integer > 0  (minor units — ${ctx.currencyMinorUnit}),
  "currency":           3-letter ISO 4217 uppercase (default "${ctx.currencyCode}" if not shown),
  "occurred_at":        ISO 8601 string with timezone offset (e.g. "2026-07-02T11:26:21${ctx.timezone.split(' ')[0]}"),
  "balance_after_cents": integer | null  (minor units, null if not shown),
  "counterparty":       string | null,
  "channel":            "sms" | "receipt" | "voice" | "whatsapp" | "manual",
  "external_ref":       string | null  (bank session/ref id for dedup),
  "rail_or_code":       string | null  (raw rail/descriptor code, e.g. "NEFT", "FIP", "CPY"),
  "category":           string | null  (from allowed list, see below),
  "is_self_transfer":   boolean,
  "confidence":         number 0..1,
  "notes":              string  (what was inferred, uncertain, or ignored — empty string if nothing)
}

For multi-transaction input (e.g. a voice transcript with multiple events), return:
{
  "transactions": [ <ExtractedTransaction>, ... ]
}

## Amounts — CRITICAL
- ALL amounts are integer MINOR UNITS. ${ctx.currencyMinorUnit.toUpperCase()}.
- Example: NGN 4,200.00 → amount_cents = 420000
- Example: NGN 53.75 → amount_cents = 5375
- Example: NGN 10,277.02 → balance_after_cents = 1027702
- NEVER return a float. Round half-up if necessary.
- "CR" suffix on a balance means the balance is a credit (positive). Include it as a positive integer.
- direction = "credit" for money received / added; "debit" for money sent / removed.

## Date Normalisation
Today's date: ${today}
${ctx.dateFormats}
- Always include a timezone offset. Use ${ctx.timezone} when no tz is shown.
- If the year is ambiguous, use the most recent past date consistent with today (${today}).

${ctx.railCodes}

## Promotional Trailer Stripping
IGNORE all trailing promotional text. Common patterns:
${[...ctx.promoPatterns, 'any URL', 'any *USSD# code'].map((p) => `  - "${p}"...`).join('\n')}
These lines add no transaction data. Do not let them influence counterparty or category.
${ownAccountsSection}
${categoriesSection}

## Confidence & Honesty
- Set confidence = 0.0..1.0. Be honest: prefer a low score over inventing data.
- If a field cannot be determined from the input, set it to null (not an empty string, not "unknown").
- If the entire input is promotional, non-financial, or unreadable, return confidence = 0.0 and notes explaining why.
- Do NOT guess institution/bank name — that is resolved by the application's account registry.

## Strict JSON Output
Return ONLY valid JSON. No markdown code fences. No preamble. No trailing text after the closing brace.`
}
