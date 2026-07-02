import { pgTable, uuid, text, integer, date, timestamp, pgEnum } from 'drizzle-orm/pg-core'

export const txType = pgEnum('tx_type', ['income', 'expense'])
export const txSource = pgEnum('tx_source', ['manual', 'nl', 'voice', 'receipt'])
export const acctType = pgEnum('acct_type', ['cash', 'card', 'bank', 'other'])

export const profiles = pgTable('profiles', {
  id: uuid('id').primaryKey(),            // == auth.users.id
  email: text('email'),
  currency: text('currency').notNull().default('USD'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const accounts = pgTable('accounts', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  type: acctType('type').notNull().default('cash'),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

export const categories = pgTable('categories', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  kind: txType('kind').notNull(),
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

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
})

export const budgets = pgTable('budgets', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  categoryId: uuid('category_id').notNull(),
  month: text('month').notNull(),         // 'YYYY-MM'
  limitCents: integer('limit_cents').notNull(),
})

export const goals = pgTable('goals', {
  id: uuid('id').primaryKey().defaultRandom(),
  userId: uuid('user_id').notNull(),
  name: text('name').notNull(),
  targetCents: integer('target_cents').notNull(),
  savedCents: integer('saved_cents').notNull().default(0),
  targetDate: date('target_date'),            // nullable
  createdAt: timestamp('created_at', { withTimezone: true }).defaultNow().notNull(),
})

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
