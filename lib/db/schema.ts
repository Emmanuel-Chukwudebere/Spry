import {
  pgTable,
  uuid,
  text,
  integer,
  date,
  timestamp,
  pgEnum,
  boolean,
  numeric,
  customType,
} from 'drizzle-orm/pg-core'

// ---------------------------------------------------------------------------
// pgvector custom type (dimension 1024 for Mistral embeddings)
// Drizzle ORM has no built-in vector type; we declare it here and the actual
// `vector(1024)` column is created in the SQL migration (0002_intelligence_core.sql).
// The customType lets TypeScript treat the column as `number[]` at the app layer.
// ---------------------------------------------------------------------------
const vector = customType<{ data: number[]; driverData: string }>({
  dataType() {
    return 'vector(1024)'
  },
  toDriver(value: number[]): string {
    return `[${value.join(',')}]`
  },
  fromDriver(value: string): number[] {
    return value
      .replace(/^\[|\]$/g, '')
      .split(',')
      .map(Number)
  },
})

// ---------------------------------------------------------------------------
// Enums
// ---------------------------------------------------------------------------
export const txType = pgEnum('tx_type', ['income', 'expense'])

// Extended to cover all ingestion channels (was: manual, nl, voice, receipt)
export const txSource = pgEnum('tx_source', [
  'manual',
  'nl',
  'voice',
  'receipt',
  'sms',
  'whatsapp',
])

export const acctType = pgEnum('acct_type', ['cash', 'card', 'bank', 'other'])

// R-PRICE: 4-tier ladder (PRD §12.1). 'paid' is a LEGACY value kept for existing
// rows (maps to 'plus' at the app layer via billing/entitlements.normalizePlan);
// it is not removed. New values added via ALTER TYPE ... ADD VALUE in 0007.
export const planEnum = pgEnum('plan', [
  'free',
  'paid',
  'plus',
  'pro',
  'premium',
])

export const reviewStatus = pgEnum('review_status', [
  'auto',
  'pending',
  'confirmed',
  'rejected',
])

// ---------------------------------------------------------------------------
// profiles
// ---------------------------------------------------------------------------
export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(), // == auth.users.id
  email: text('email'),
  currency: text('currency').notNull().default('NGN'),
  country: text('country').notNull().default('NG'),
  plan: planEnum('plan').notNull().default('free'),
  /** R-PRICE billing period for a paid plan; null on free / never-subscribed. */
  planPeriod: text('plan_period'), // 'monthly' | 'annual'
  /** R-PRICE next renewal instant (set by the Paystack webhook); null on free. */
  planRenewsAt: timestamp('plan_renews_at', { withTimezone: true }),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// accounts
// ---------------------------------------------------------------------------
export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  type: acctType('type').notNull().default('cash'),
  /** e.g. "First Bank", "Opay", "Kuda" — powers account registry + self-transfer netting */
  institution: text('institution'),
  /** masked account number/ref, e.g. "...491" */
  accountRef: text('account_ref'),
  /** true = user owns this account; false = a counterparty account tracked for reference */
  isOwn: boolean('is_own').notNull().default(true),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// categories
// ---------------------------------------------------------------------------
export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  kind: txType('kind').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// transactions
// ---------------------------------------------------------------------------
export const transactions = pgTable('transactions', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  accountId: uuid('account_id'),
  amountCents: integer('amount_cents').notNull(),
  type: txType('type').notNull(),
  categoryId: uuid('category_id'),
  merchant: text('merchant'),
  occurredOn: date('occurred_on').notNull(),
  note: text('note'),
  source: txSource('source').notNull().default('manual'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),

  // Multi-currency support (USD earners, FX income)
  currency: text('currency').notNull().default('NGN'),
  originalAmountCents: integer('original_amount_cents'),
  originalCurrency: text('original_currency'),
  fxRate: numeric('fx_rate'),

  // Self-transfer netting: link the two legs of a transfer between own accounts
  isTransfer: boolean('is_transfer').notNull().default(false),
  transferGroupId: uuid('transfer_group_id'),

  // Cross-source deduplication
  externalRef: text('external_ref'),
  dedupHash: text('dedup_hash'),

  // AI extraction quality metadata
  confidence: numeric('confidence'),
  reviewStatus: reviewStatus('review_status').notNull().default('pending'),

  // Counterparty (vendor/person name from SMS/receipt)
  counterparty: text('counterparty'),

  // Tax intelligence
  taxDeductible: boolean('tax_deductible'),
  taxNote: text('tax_note'),
})

// ---------------------------------------------------------------------------
// budgets
// ---------------------------------------------------------------------------
export const budgets = pgTable('budgets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  categoryId: uuid('category_id').notNull(),
  month: text('month').notNull(), // 'YYYY-MM'
  limitCents: integer('limit_cents').notNull(),
})

// ---------------------------------------------------------------------------
// goals
// ---------------------------------------------------------------------------
export const goals = pgTable('goals', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  targetCents: integer('target_cents').notNull(),
  savedCents: integer('saved_cents').notNull().default(0),
  targetDate: date('target_date'), // nullable
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// raw_captures  (NEW)
// Append-only audit log for all ingestion events. AML-friendly; immutable.
// Stores the original raw input before AI extraction so we can re-run models,
// debug errors, and produce an audit trail within 72h.
// ---------------------------------------------------------------------------
export const rawCaptures = pgTable('raw_captures', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  /** ingestion channel: 'sms' | 'receipt' | 'voice' | 'whatsapp' | 'manual' */
  channel: text('channel').notNull(),
  rawText: text('raw_text'),
  /** Supabase Storage path for image/audio files */
  mediaPath: text('media_path'),
  /** FK to transactions.id — null until extraction is accepted */
  parsedTransactionId: uuid('parsed_transaction_id'),
  /** model used for extraction, e.g. "mistral-small-latest" */
  model: text('model'),
  /** AI confidence score 0..1 */
  confidence: numeric('confidence'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// category_learning  (NEW, pgvector)
// Per-user embedding lookup table powering learned categorization (the moat).
// The `embedding` column is declared as vector(1024) in the SQL migration.
// Drizzle customType above lets app code pass number[] and get number[] back.
// ---------------------------------------------------------------------------
export const categoryLearning = pgTable('category_learning', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  merchantPattern: text('merchant_pattern').notNull(),
  categoryId: uuid('category_id'),
  weight: numeric('weight').notNull().default('1'),
  /** vector(1024) — Mistral embed-3 embeddings. See 0002_intelligence_core.sql */
  embedding: vector('embedding'),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// fx_rates  (NEW)
// Shared reference data — no user_id. Populated by service role / cron only.
// RLS: authenticated users can SELECT; no INSERT/UPDATE/DELETE via normal auth.
// ---------------------------------------------------------------------------
export const fxRates = pgTable('fx_rates', {
  id: uuid('id').primaryKey().defaultRandom(),
  base: text('base').notNull(),
  quote: text('quote').notNull(),
  /** rate expressed as minor units of quote per 1 unit of base (e.g. USD→NGN: 161200 = ₦1612.00) */
  rateCents: integer('rate_cents').notNull(),
  source: text('source'),
  capturedAt: timestamp('captured_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// usage_counters  (NEW, R-PRICE)
// Per-period usage metering for entitlement enforcement. One row per
// (user_id, metric, period): metric ∈ {'ingest','chat'}; period is a month key
// 'YYYY-MM' (aiParsesPerMonth) or a day key 'YYYY-MM-DD' (chatPerDay). The app
// increments atomically via the increment_usage RPC (0007) and compares the
// returned count to the plan's limit. RLS owner-only (auth.uid() = user_id).
// ---------------------------------------------------------------------------
export const usageCounters = pgTable('usage_counters', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  metric: text('metric').notNull(),
  /** 'YYYY-MM' for monthly metrics, 'YYYY-MM-DD' for daily metrics. */
  period: text('period').notNull(),
  count: integer('count').notNull().default(0),
  updatedAt: timestamp('updated_at', { withTimezone: true }).defaultNow().notNull(),
})

// ---------------------------------------------------------------------------
// Inferred types
// ---------------------------------------------------------------------------
export type Transaction = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert
export type Category = typeof categories.$inferSelect
export type NewCategory = typeof categories.$inferInsert
export type Account = typeof accounts.$inferSelect
export type NewAccount = typeof accounts.$inferInsert
export type Budget = typeof budgets.$inferSelect
export type NewBudget = typeof budgets.$inferInsert
export type Goal = typeof goals.$inferSelect
export type NewGoal = typeof goals.$inferInsert
export type Profile = typeof profiles.$inferSelect
export type NewProfile = typeof profiles.$inferInsert
export type RawCapture = typeof rawCaptures.$inferSelect
export type NewRawCapture = typeof rawCaptures.$inferInsert
export type CategoryLearning = typeof categoryLearning.$inferSelect
export type NewCategoryLearning = typeof categoryLearning.$inferInsert
export type FxRate = typeof fxRates.$inferSelect
export type NewFxRate = typeof fxRates.$inferInsert
export type UsageCounter = typeof usageCounters.$inferSelect
export type NewUsageCounter = typeof usageCounters.$inferInsert
