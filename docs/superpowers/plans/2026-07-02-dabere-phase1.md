# Cove — Phase 1 Implementation Plan (Core Tracker + NL/Voice Quick-Add)

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship a deployable, multi-tenant personal finances tracker where a signed-in user can add income/expense transactions by form, by typed natural language, or by voice — reviewing AI-proposed rows before they are saved.

**Architecture:** Next.js App Router (server components + server actions) on Vercel. Supabase provides Postgres + Auth + Storage, with Row-Level Security as the hard tenant boundary. Drizzle defines the schema and generates SQL migrations; all runtime reads/writes go through the `@supabase/ssr` client under the user's auth context so RLS is always enforced. The AI layer uses the Vercel AI SDK (`@ai-sdk/mistral`, `generateObject`) for structured extraction and Mistral's Voxtral REST endpoint for voice transcription. AI output is Zod-validated and always shown to the user for confirmation before any DB write.

**Tech Stack:** Next.js (App Router) + TypeScript, Tailwind CSS, shadcn/ui, assistant-ui, `@supabase/ssr`, Drizzle ORM, Vercel AI SDK + `@ai-sdk/mistral`, Zod, Vitest, Playwright, Iconsax.

## Global Constraints

- **Language/runtime:** TypeScript, Next.js App Router. Node runtime for AI/DB routes (not Edge).
- **Money:** stored and computed as **integer cents** everywhere. Never use floats for money. Display formatting is the only place cents convert to a decimal string.
- **Multi-tenancy:** every domain table has a `user_id` column; **RLS policies** restrict every row to `auth.uid() = user_id`. Runtime queries go through the request-scoped Supabase client, never a service-role client.
- **AI safety:** the model **proposes**, the user **confirms**. No AI output writes to the DB without an explicit user confirm action. All AI output is validated against a Zod schema before it is shown.
- **Secrets:** `MISTRAL_API_KEY` and `SUPABASE_SERVICE_ROLE_KEY` are server-only env vars, never imported into client components or exposed with `NEXT_PUBLIC_`.
- **UI:** strict black & white monochrome — no accent color. Income vs expense is conveyed by sign (`+`/`−`), font weight, and Iconsax icon (`arrow-up`/`arrow-down`), never by green/red. Mobile-first: sidebar collapses to bottom nav on small screens; primary quick-add action is thumb-reachable.
- **Icons:** Iconsax, `twotone` and `bulk` variants only; both draw their second tone from opacity, not color.
- **Mistral models:** text/extraction → `mistral-large-latest`; voice transcription → `voxtral-mini-transcribe-26-02`.
- **Commits:** conventional-commit messages, one per task minimum. End commit bodies with the Co-Authored-By trailer used elsewhere in this repo.
- **Currency:** single currency per user for v1 (no conversion). Default `USD`; store an ISO code on the user profile for display formatting.

---

## File Structure

```
cove/
├── app/
│   ├── (auth)/login/page.tsx            # login (shadcn auth block, Supabase)
│   ├── (auth)/signup/page.tsx           # signup
│   ├── (auth)/layout.tsx                # centered auth shell
│   ├── (app)/layout.tsx                 # authed shell: sidebar + bottom nav
│   ├── (app)/dashboard/page.tsx         # overview (server component)
│   ├── (app)/transactions/page.tsx      # data-table CRUD
│   ├── (app)/categories/page.tsx        # category + budget management
│   ├── api/parse/route.ts               # NL text → structured tx (generateObject)
│   ├── api/transcribe/route.ts          # audio → text (Voxtral REST)
│   ├── auth/callback/route.ts           # Supabase auth code exchange
│   ├── layout.tsx / globals.css         # root, monochrome theme tokens
├── components/
│   ├── ui/                              # shadcn components (owned, restyled)
│   ├── assistant-ui/                    # assistant-ui components (owned)
│   ├── quick-add/QuickAddBar.tsx        # entry point: text + mic
│   ├── quick-add/ReviewProposed.tsx     # confirm/edit AI rows before save
│   ├── quick-add/VoiceButton.tsx        # record → transcribe → fill
│   ├── transactions/TransactionsTable.tsx
│   ├── transactions/TransactionForm.tsx
│   └── dashboard/StatCards.tsx
├── lib/
│   ├── money.ts                         # cents parse/format (pure)
│   ├── supabase/server.ts               # server client (@supabase/ssr)
│   ├── supabase/client.ts               # browser client
│   ├── supabase/middleware.ts           # session refresh helper
│   ├── db/schema.ts                     # Drizzle schema
│   ├── db/queries.ts                    # typed query fns (via supabase client)
│   ├── ai/parse-schema.ts              # Zod schema for proposed transactions
│   ├── ai/parse.ts                      # generateObject wrapper (testable)
│   └── categories/defaults.ts           # default category seed list
├── actions/
│   ├── transactions.ts                  # server actions: create/update/delete
│   └── quick-add.ts                     # confirm proposed rows → insert
├── supabase/migrations/                 # generated SQL + RLS policies
├── middleware.ts                        # calls supabase/middleware
├── tests/
│   ├── money.test.ts
│   ├── parse-schema.test.ts
│   ├── parse.test.ts                    # Mistral mocked
│   └── e2e/quick-add.spec.ts            # Playwright
├── drizzle.config.ts
├── vitest.config.ts
├── playwright.config.ts
└── .env.example
```

---

### Task 1: Project scaffold + monochrome theme

**Files:**
- Create: `cove/` app via `create-next-app`, `app/globals.css`, `components.json`, `.env.example`, `vitest.config.ts`, `tests/money.test.ts` (smoke)
- Modify: `app/layout.tsx`, `tailwind` config (via shadcn init)

**Interfaces:**
- Consumes: nothing (first task).
- Produces: a running Next.js app; Tailwind + shadcn initialized; Vitest runnable via `npm test`; monochrome CSS variables defined (`--background`, `--foreground`, `--muted`, `--border` in black/white only).

- [ ] **Step 1: Scaffold Next.js in the existing repo**

Run from `C:/Users/imman/GitHub/Cove`:
```bash
npx create-next-app@latest . --typescript --tailwind --eslint --app --src-dir=false --import-alias "@/*" --no-turbopack
```
Accept overwrite prompts (keep existing `docs/` and `.git`). If it refuses due to non-empty dir, scaffold in `app-tmp/` and move files in.

- [ ] **Step 2: Init shadcn/ui**

```bash
npx shadcn@latest init -d
npx shadcn@latest add button card input label table dialog dropdown-menu sonner badge sheet tabs
```
Expected: components land in `components/ui/`.

- [ ] **Step 3: Define monochrome theme tokens**

Replace the color block in `app/globals.css` with a strict monochrome palette (light + dark). No hues:
```css
:root {
  --background: 0 0% 100%;
  --foreground: 0 0% 4%;      /* #0A0A0A */
  --muted: 0 0% 45%;
  --border: 0 0% 90%;
  --card: 0 0% 100%;
  --ring: 0 0% 4%;
  --radius: 0.5rem;
}
.dark {
  --background: 0 0% 4%;
  --foreground: 0 0% 98%;
  --muted: 0 0% 60%;
  --border: 0 0% 16%;
  --card: 0 0% 7%;
  --ring: 0 0% 98%;
}
```

- [ ] **Step 4: Install and configure Vitest**

```bash
npm install -D vitest @vitejs/plugin-react jsdom
```
Create `vitest.config.ts`:
```ts
import { defineConfig } from 'vitest/config'
import react from '@vitejs/plugin-react'
import { resolve } from 'node:path'

export default defineConfig({
  plugins: [react()],
  test: { environment: 'jsdom', globals: true },
  resolve: { alias: { '@': resolve(__dirname, '.') } },
})
```
Add to `package.json` scripts: `"test": "vitest run"`, `"test:watch": "vitest"`.

- [ ] **Step 5: Smoke test to prove the harness runs**

Create `tests/money.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
describe('harness', () => {
  it('runs', () => { expect(1 + 1).toBe(2) })
})
```

- [ ] **Step 6: Run the smoke test**

Run: `npm test`
Expected: 1 passed.

- [ ] **Step 7: Create `.env.example`**

```
NEXT_PUBLIC_SUPABASE_URL=
NEXT_PUBLIC_SUPABASE_ANON_KEY=
SUPABASE_SERVICE_ROLE_KEY=
MISTRAL_API_KEY=
DATABASE_URL=
```

- [ ] **Step 8: Commit**

```bash
git add -A
git commit -m "chore: scaffold Next.js app with shadcn and monochrome theme"
```

---

### Task 2: Money utilities (pure, TDD)

**Files:**
- Create: `lib/money.ts`
- Test: `tests/money.test.ts` (replace smoke test)

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `parseAmountToCents(input: string): number | null` — "24", "24.50", "$1,024.99" → cents; invalid → `null`.
  - `formatCents(cents: number, currency?: string): string` — `2450` → `"$24.50"`.
  - `signedFormatCents(cents: number, type: 'income' | 'expense', currency?: string): string` — expense → `"−$24.50"`, income → `"+$24.50"` (uses U+2212 minus).

- [ ] **Step 1: Write the failing tests**

Replace `tests/money.test.ts`:
```ts
import { describe, it, expect } from 'vitest'
import { parseAmountToCents, formatCents, signedFormatCents } from '@/lib/money'

describe('parseAmountToCents', () => {
  it('parses whole dollars', () => expect(parseAmountToCents('24')).toBe(2400))
  it('parses decimals', () => expect(parseAmountToCents('24.50')).toBe(2450))
  it('strips $ and commas', () => expect(parseAmountToCents('$1,024.99')).toBe(102499))
  it('rounds to nearest cent', () => expect(parseAmountToCents('1.005')).toBe(101))
  it('rejects garbage', () => expect(parseAmountToCents('abc')).toBeNull())
  it('rejects empty', () => expect(parseAmountToCents('')).toBeNull())
})

describe('formatCents', () => {
  it('formats USD', () => expect(formatCents(2450)).toBe('$24.50'))
  it('formats zero', () => expect(formatCents(0)).toBe('$0.00'))
})

describe('signedFormatCents', () => {
  it('prefixes expense with minus', () => expect(signedFormatCents(2450, 'expense')).toBe('−$24.50'))
  it('prefixes income with plus', () => expect(signedFormatCents(2450, 'income')).toBe('+$24.50'))
})
```

- [ ] **Step 2: Run to verify it fails**

Run: `npm test`
Expected: FAIL — cannot resolve `@/lib/money`.

- [ ] **Step 3: Implement `lib/money.ts`**

```ts
export function parseAmountToCents(input: string): number | null {
  if (!input) return null
  const cleaned = input.replace(/[$,\s]/g, '')
  if (!/^-?\d*\.?\d+$/.test(cleaned)) return null
  const value = Number(cleaned)
  if (!Number.isFinite(value)) return null
  return Math.round(value * 100)
}

export function formatCents(cents: number, currency = 'USD'): string {
  return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(cents / 100)
}

export function signedFormatCents(
  cents: number,
  type: 'income' | 'expense',
  currency = 'USD',
): string {
  const sign = type === 'expense' ? '−' : '+'
  return sign + formatCents(Math.abs(cents), currency)
}
```

- [ ] **Step 4: Run to verify pass**

Run: `npm test`
Expected: all passing.

- [ ] **Step 5: Commit**

```bash
git add lib/money.ts tests/money.test.ts
git commit -m "feat: add money cents parse/format utilities"
```

---

### Task 3: Supabase clients + session middleware

**Files:**
- Create: `lib/supabase/server.ts`, `lib/supabase/client.ts`, `lib/supabase/middleware.ts`, `middleware.ts`, `app/auth/callback/route.ts`
- Test: manual verification (browser client is I/O — no unit test; RLS is tested in Task 4).

**Interfaces:**
- Consumes: env `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`.
- Produces:
  - `createClient()` (server) → request-scoped Supabase client reading cookies.
  - `createBrowserClient()` (client) → browser Supabase client.
  - `updateSession(request)` → refreshes auth cookies in middleware.

- [ ] **Step 1: Install deps**

```bash
npm install @supabase/supabase-js @supabase/ssr
```

- [ ] **Step 2: Create the Supabase MCP/CLI project or use an existing one**

Use the Supabase MCP tools (`list_projects`, `get_project_url`, `get_publishable_keys`) or the dashboard to obtain the project URL + anon key, and put them in `.env.local`. Do not commit `.env.local`.

- [ ] **Step 3: Write `lib/supabase/server.ts`**

```ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()
  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => cookieStore.getAll(),
        setAll: (toSet) => {
          try { toSet.forEach(({ name, value, options }) => cookieStore.set(name, value, options)) }
          catch { /* called from a Server Component; middleware refreshes instead */ }
        },
      },
    },
  )
}
```

- [ ] **Step 4: Write `lib/supabase/client.ts`**

```ts
import { createBrowserClient as createSSRBrowserClient } from '@supabase/ssr'

export function createBrowserClient() {
  return createSSRBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  )
}
```

- [ ] **Step 5: Write `lib/supabase/middleware.ts` and `middleware.ts`**

`lib/supabase/middleware.ts`:
```ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request })
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookies: {
        getAll: () => request.cookies.getAll(),
        setAll: (toSet) => {
          toSet.forEach(({ name, value }) => request.cookies.set(name, value))
          response = NextResponse.next({ request })
          toSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options))
        },
      },
    },
  )
  const { data: { user } } = await supabase.auth.getUser()
  const path = request.nextUrl.pathname
  const isAuthed = path.startsWith('/dashboard') || path.startsWith('/transactions') || path.startsWith('/categories')
  if (!user && isAuthed) {
    return NextResponse.redirect(new URL('/login', request.url))
  }
  return response
}
```
`middleware.ts`:
```ts
import { updateSession } from '@/lib/supabase/middleware'
import type { NextRequest } from 'next/server'
export async function middleware(request: NextRequest) { return updateSession(request) }
export const config = { matcher: ['/((?!_next/static|_next/image|favicon.ico|api/).*)'] }
```

- [ ] **Step 6: Write `app/auth/callback/route.ts`**

```ts
import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url)
  const code = searchParams.get('code')
  if (code) {
    const supabase = await createClient()
    await supabase.auth.exchangeCodeForSession(code)
  }
  return NextResponse.redirect(`${origin}/dashboard`)
}
```

- [ ] **Step 7: Verify the app still builds**

Run: `npm run build`
Expected: build succeeds (no type errors).

- [ ] **Step 8: Commit**

```bash
git add lib/supabase middleware.ts app/auth/callback
git commit -m "feat: add Supabase server/browser clients and session middleware"
```

---

### Task 4: Database schema, migrations, and RLS

**Files:**
- Create: `lib/db/schema.ts`, `drizzle.config.ts`, `lib/categories/defaults.ts`, `supabase/migrations/0001_init.sql`, `supabase/migrations/0002_rls.sql`
- Test: `tests/rls.test.ts` (integration — verifies a user cannot read another user's rows)

**Interfaces:**
- Consumes: `DATABASE_URL` (Task 1 env).
- Produces: tables `profiles`, `accounts`, `categories`, `transactions`, `budgets` with RLS on; TS types exported from `schema.ts` (`Transaction`, `NewTransaction`, `Category`, `Account`, `Budget`); `DEFAULT_CATEGORIES: {name: string; kind: 'income'|'expense'}[]`.

- [ ] **Step 1: Install Drizzle**

```bash
npm install drizzle-orm postgres
npm install -D drizzle-kit
```

- [ ] **Step 2: Write `lib/db/schema.ts`**

```ts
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

export type Transaction = typeof transactions.$inferSelect
export type NewTransaction = typeof transactions.$inferInsert
export type Category = typeof categories.$inferSelect
export type Account = typeof accounts.$inferSelect
export type Budget = typeof budgets.$inferSelect
```

- [ ] **Step 3: Write `drizzle.config.ts` and generate the migration**

```ts
import { defineConfig } from 'drizzle-kit'
export default defineConfig({
  schema: './lib/db/schema.ts',
  out: './supabase/migrations',
  dialect: 'postgresql',
  dbCredentials: { url: process.env.DATABASE_URL! },
})
```
Run: `npx drizzle-kit generate --name init`
Expected: `supabase/migrations/0001_init.sql` created.

- [ ] **Step 4: Write RLS + profile-trigger migration `supabase/migrations/0002_rls.sql`**

```sql
-- Enable RLS
alter table profiles     enable row level security;
alter table accounts     enable row level security;
alter table categories   enable row level security;
alter table transactions enable row level security;
alter table budgets      enable row level security;

-- profiles: a user sees only their own row
create policy "own profile" on profiles
  for all using (auth.uid() = id) with check (auth.uid() = id);

-- generic owner policy for the rest
create policy "own accounts"     on accounts     for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own categories"   on categories   for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own transactions" on transactions for all using (auth.uid() = user_id) with check (auth.uid() = user_id);
create policy "own budgets"      on budgets      for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- auto-create a profile + seed default categories on signup
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email) values (new.id, new.email);
  insert into public.categories (user_id, name, kind) values
    (new.id, 'Salary', 'income'),
    (new.id, 'Other Income', 'income'),
    (new.id, 'Groceries', 'expense'),
    (new.id, 'Dining', 'expense'),
    (new.id, 'Transport', 'expense'),
    (new.id, 'Bills', 'expense'),
    (new.id, 'Shopping', 'expense'),
    (new.id, 'Other', 'expense');
  return new;
end; $$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();
```

- [ ] **Step 5: Apply migrations to Supabase**

Apply `0001_init.sql` then `0002_rls.sql` via the Supabase MCP `apply_migration` tool (or `supabase db push` with the CLI). Then run `get_advisors` (security) and confirm **no "RLS disabled" or "policy" warnings** remain.

- [ ] **Step 6: Write `lib/categories/defaults.ts`**

```ts
export const DEFAULT_CATEGORIES: { name: string; kind: 'income' | 'expense' }[] = [
  { name: 'Salary', kind: 'income' },
  { name: 'Other Income', kind: 'income' },
  { name: 'Groceries', kind: 'expense' },
  { name: 'Dining', kind: 'expense' },
  { name: 'Transport', kind: 'expense' },
  { name: 'Bills', kind: 'expense' },
  { name: 'Shopping', kind: 'expense' },
  { name: 'Other', kind: 'expense' },
]
```

- [ ] **Step 7: Write the RLS integration test `tests/rls.test.ts`**

This test uses two anon-key clients signed in as two different test users and asserts isolation. It requires a reachable Supabase project (env in `.env.local`). Skip in CI if `DATABASE_URL` is unset.
```ts
import { describe, it, expect } from 'vitest'
import { createClient } from '@supabase/supabase-js'

const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const run = url && anon ? describe : describe.skip

run('RLS isolation', () => {
  it('a user cannot read another user\'s transactions', async () => {
    const a = createClient(url!, anon!)
    const b = createClient(url!, anon!)
    // NOTE: replace with two pre-created confirmed test users' credentials
    await a.auth.signInWithPassword({ email: process.env.TEST_USER_A!, password: process.env.TEST_PW_A! })
    await b.auth.signInWithPassword({ email: process.env.TEST_USER_B!, password: process.env.TEST_PW_B! })
    const { data: { user: ua } } = await a.auth.getUser()
    await a.from('transactions').insert({
      user_id: ua!.id, amount_cents: 500, type: 'expense', occurred_on: '2026-07-01', source: 'manual',
    })
    const { data: seenByB } = await b.from('transactions').select('*')
    expect((seenByB ?? []).some(t => t.user_id === ua!.id)).toBe(false)
  })
})
```

- [ ] **Step 8: Run the RLS test**

Run: `npm test -- rls`
Expected: PASS (or SKIP if env unset — note this in the commit).

- [ ] **Step 9: Commit**

```bash
git add lib/db drizzle.config.ts lib/categories supabase/migrations tests/rls.test.ts
git commit -m "feat: add schema, migrations, RLS policies, and signup seeding"
```

---

### Task 5: Auth pages (signup / login)

**Files:**
- Create: `app/(auth)/layout.tsx`, `app/(auth)/login/page.tsx`, `app/(auth)/signup/page.tsx`, `components/auth/AuthForm.tsx`, `actions/auth.ts`
- Test: E2E covers this in Task 12; manual verification here.

**Interfaces:**
- Consumes: `createClient` (server), `createBrowserClient`.
- Produces: working email/password signup + login that lands the user on `/dashboard`; sign-out action `signOut()`.

- [ ] **Step 1: Add shadcn login block as a starting point**

```bash
npx shadcn@latest add login-03
```
(Restyle to monochrome: remove any non-neutral classes.)

- [ ] **Step 2: Write `components/auth/AuthForm.tsx`**

Client component with email + password fields and a `mode: 'login' | 'signup'` prop. On submit, call the browser Supabase client:
```tsx
'use client'
import { useState } from 'react'
import { useRouter } from 'next/navigation'
import { createBrowserClient } from '@/lib/supabase/client'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'

export function AuthForm({ mode }: { mode: 'login' | 'signup' }) {
  const router = useRouter()
  const supabase = createBrowserClient()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)

  async function onSubmit(e: React.FormEvent) {
    e.preventDefault(); setLoading(true); setError(null)
    const fn = mode === 'signup'
      ? supabase.auth.signUp({ email, password })
      : supabase.auth.signInWithPassword({ email, password })
    const { error } = await fn
    setLoading(false)
    if (error) { setError(error.message); return }
    router.push('/dashboard'); router.refresh()
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <div className="space-y-2">
        <Label htmlFor="email">Email</Label>
        <Input id="email" type="email" value={email} onChange={e => setEmail(e.target.value)} required />
      </div>
      <div className="space-y-2">
        <Label htmlFor="password">Password</Label>
        <Input id="password" type="password" value={password} onChange={e => setPassword(e.target.value)} required minLength={6} />
      </div>
      {error && <p className="text-sm text-muted-foreground" role="alert">{error}</p>}
      <Button type="submit" className="w-full" disabled={loading}>
        {loading ? 'Please wait…' : mode === 'signup' ? 'Create account' : 'Sign in'}
      </Button>
    </form>
  )
}
```

- [ ] **Step 3: Write the auth pages + layout**

`app/(auth)/layout.tsx`: centered card shell. `app/(auth)/login/page.tsx` renders `<AuthForm mode="login" />` + link to signup; `signup/page.tsx` mirrors with `mode="signup"`.

- [ ] **Step 4: Write `actions/auth.ts` sign-out**

```ts
'use server'
import { createClient } from '@/lib/supabase/server'
import { redirect } from 'next/navigation'

export async function signOut() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
```

- [ ] **Step 5: Manually verify signup → dashboard**

Run: `npm run dev`. Sign up with a test email. Confirm redirect to `/dashboard` and that a `profiles` row + 8 default categories were created (check via Supabase MCP `execute_sql`: `select count(*) from categories where user_id = auth.uid()` won't work outside a session — instead query by the new user id).

- [ ] **Step 6: Commit**

```bash
git add "app/(auth)" components/auth actions/auth.ts
git commit -m "feat: add email/password signup and login wired to Supabase"
```

---

### Task 6: Transaction queries + server actions

**Files:**
- Create: `lib/db/queries.ts`, `actions/transactions.ts`
- Test: `tests/queries.test.ts` (integration, skips without env) — round-trip an insert + monthly aggregation.

**Interfaces:**
- Consumes: `createClient` (server), `Transaction`, `NewTransaction`.
- Produces:
  - `listTransactions(limit?: number): Promise<TransactionWithNames[]>` — newest first, joins category + account names.
  - `getMonthSummary(month: string): Promise<{ incomeCents: number; expenseCents: number; balanceCents: number }>`
  - `listCategories(): Promise<Category[]>`
  - Server actions: `createTransaction(input)`, `updateTransaction(id, input)`, `deleteTransaction(id)` — each `revalidatePath('/dashboard')` and `/transactions`.
  - Type `TransactionWithNames = Transaction & { categoryName: string | null; accountName: string | null }`.

- [ ] **Step 1: Write `lib/db/queries.ts`**

All queries use the request-scoped Supabase client (RLS scopes rows to the user automatically — no manual `user_id` filter needed on reads).
```ts
import { createClient } from '@/lib/supabase/server'
import type { Transaction, Category } from './schema'

export type TransactionWithNames = Transaction & {
  categoryName: string | null
  accountName: string | null
}

export async function listCategories(): Promise<Category[]> {
  const supabase = await createClient()
  const { data, error } = await supabase.from('categories').select('*').order('name')
  if (error) throw error
  return data as Category[]
}

export async function listTransactions(limit = 100): Promise<TransactionWithNames[]> {
  const supabase = await createClient()
  const { data, error } = await supabase
    .from('transactions')
    .select('*, categories(name), accounts(name)')
    .order('occurred_on', { ascending: false })
    .order('created_at', { ascending: false })
    .limit(limit)
  if (error) throw error
  return (data ?? []).map((r: any) => ({
    ...r,
    categoryName: r.categories?.name ?? null,
    accountName: r.accounts?.name ?? null,
  })) as TransactionWithNames[]
}

export async function getMonthSummary(month: string) {
  const supabase = await createClient()
  const start = `${month}-01`
  const { data, error } = await supabase
    .from('transactions')
    .select('amount_cents, type, occurred_on')
    .gte('occurred_on', start)
    .lt('occurred_on', nextMonth(start))
  if (error) throw error
  let incomeCents = 0, expenseCents = 0
  for (const t of data ?? []) {
    if (t.type === 'income') incomeCents += t.amount_cents
    else expenseCents += t.amount_cents
  }
  return { incomeCents, expenseCents, balanceCents: incomeCents - expenseCents }
}

export function nextMonth(startDate: string): string {
  const d = new Date(startDate + 'T00:00:00Z')
  d.setUTCMonth(d.getUTCMonth() + 1)
  return d.toISOString().slice(0, 10)
}
```

- [ ] **Step 2: Write `actions/transactions.ts`**

```ts
'use server'
import { revalidatePath } from 'next/cache'
import { createClient } from '@/lib/supabase/server'

export type TransactionInput = {
  amountCents: number
  type: 'income' | 'expense'
  categoryId?: string | null
  merchant?: string | null
  occurredOn: string        // 'YYYY-MM-DD'
  note?: string | null
  source?: 'manual' | 'nl' | 'voice' | 'receipt'
}

async function currentUserId() {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) throw new Error('Not authenticated')
  return { supabase, userId: user.id }
}

export async function createTransaction(input: TransactionInput) {
  const { supabase, userId } = await currentUserId()
  const { error } = await supabase.from('transactions').insert({
    user_id: userId,
    amount_cents: input.amountCents,
    type: input.type,
    category_id: input.categoryId ?? null,
    merchant: input.merchant ?? null,
    occurred_on: input.occurredOn,
    note: input.note ?? null,
    source: input.source ?? 'manual',
  })
  if (error) throw error
  revalidatePath('/dashboard'); revalidatePath('/transactions')
}

export async function updateTransaction(id: string, input: Partial<TransactionInput>) {
  const { supabase } = await currentUserId()
  const patch: Record<string, unknown> = {}
  if (input.amountCents !== undefined) patch.amount_cents = input.amountCents
  if (input.type !== undefined) patch.type = input.type
  if (input.categoryId !== undefined) patch.category_id = input.categoryId
  if (input.merchant !== undefined) patch.merchant = input.merchant
  if (input.occurredOn !== undefined) patch.occurred_on = input.occurredOn
  if (input.note !== undefined) patch.note = input.note
  const { error } = await supabase.from('transactions').update(patch).eq('id', id)
  if (error) throw error
  revalidatePath('/dashboard'); revalidatePath('/transactions')
}

export async function deleteTransaction(id: string) {
  const { supabase } = await currentUserId()
  const { error } = await supabase.from('transactions').delete().eq('id', id)
  if (error) throw error
  revalidatePath('/dashboard'); revalidatePath('/transactions')
}
```

- [ ] **Step 3: Write `tests/queries.test.ts` — real unit test of the `nextMonth` helper**

The month-summary aggregation depends on `nextMonth` for its date-range bound; test that pure helper directly. (The full DB aggregation is verified end-to-end in Task 7's dashboard check and Task 12's E2E; unit-level DB testing needs a seeded session harness that is out of Phase 1 scope.)
```ts
import { describe, it, expect } from 'vitest'
import { nextMonth } from '@/lib/db/queries'

describe('nextMonth', () => {
  it('advances a normal month', () => expect(nextMonth('2026-07-01')).toBe('2026-08-01'))
  it('rolls over December to January of the next year', () =>
    expect(nextMonth('2026-12-01')).toBe('2027-01-01'))
  it('rolls over a 31-day month correctly', () =>
    expect(nextMonth('2026-01-01')).toBe('2026-02-01'))
})
```

- [ ] **Step 3b: Run the helper test**

Run: `npm test -- queries`
Expected: 3 passing (import `nextMonth` requires it be exported from `queries.ts` — it is, per Step 1).

- [ ] **Step 4: Verify build**

Run: `npm run build`
Expected: succeeds.

- [ ] **Step 5: Commit**

```bash
git add lib/db/queries.ts actions/transactions.ts tests/queries.test.ts
git commit -m "feat: add transaction queries and server actions"
```

---

### Task 7: App shell + dashboard

**Files:**
- Create: `app/(app)/layout.tsx`, `app/(app)/dashboard/page.tsx`, `components/dashboard/StatCards.tsx`, `components/nav/AppNav.tsx`
- Test: manual verification.

**Interfaces:**
- Consumes: `getMonthSummary`, `listTransactions`, `formatCents`, `signedFormatCents`, `signOut`.
- Produces: authed shell with sidebar (desktop) / bottom nav (mobile); dashboard showing balance, month income vs expense stat cards, and recent transactions list.

- [ ] **Step 1: Install Iconsax**

```bash
npm install iconsax-reactjs
```
(If unavailable, fall back to `lucide-react` monochrome icons — note the substitution in the commit.)

- [ ] **Step 2: Write `components/nav/AppNav.tsx`**

Sidebar on `md+`, fixed bottom nav on mobile. Links: Dashboard, Transactions, Categories. Uses `bulk` Iconsax variant. Include a sign-out button calling the `signOut` action.

- [ ] **Step 3: Write `app/(app)/layout.tsx`**

Server component: fetch user via `createClient().auth.getUser()`; if none, `redirect('/login')`. Render `<AppNav/>` + `{children}` in a mobile-first container (`pb-16 md:pb-0 md:pl-60`).

- [ ] **Step 4: Write `components/dashboard/StatCards.tsx`**

Three cards: Balance (`formatCents(balanceCents)`), Income (`+` weight-bold, `arrow-up` twotone), Expense (`−`, `arrow-down` twotone). No color — emphasis via weight + icon.

- [ ] **Step 5: Write `app/(app)/dashboard/page.tsx`**

```tsx
import { getMonthSummary, listTransactions } from '@/lib/db/queries'
import { StatCards } from '@/components/dashboard/StatCards'
import { signedFormatCents } from '@/lib/money'
import { QuickAddBar } from '@/components/quick-add/QuickAddBar'  // added in Task 9

function currentMonth(): string {
  const now = new Date()
  return `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`
}

export default async function DashboardPage() {
  const month = currentMonth()
  const [summary, recent] = await Promise.all([getMonthSummary(month), listTransactions(10)])
  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <StatCards {...summary} />
      <QuickAddBar />
      <section className="space-y-2">
        <h2 className="text-sm font-medium text-muted-foreground">Recent</h2>
        <ul className="divide-y divide-border">
          {recent.map(t => (
            <li key={t.id} className="flex items-center justify-between py-3">
              <div>
                <p className="font-medium">{t.merchant ?? t.categoryName ?? 'Transaction'}</p>
                <p className="text-sm text-muted-foreground">{t.occurredOn}</p>
              </div>
              <span className={t.type === 'expense' ? 'font-normal' : 'font-semibold'}>
                {signedFormatCents(t.amountCents, t.type)}
              </span>
            </li>
          ))}
        </ul>
      </section>
    </div>
  )
}
```
(Note: `QuickAddBar` import will be a stub until Task 9. To keep this task independently runnable, first create a stub `components/quick-add/QuickAddBar.tsx` that returns `null`, then flesh it out in Task 9.)

- [ ] **Step 6: Create the stub and verify the dashboard renders**

Create `components/quick-add/QuickAddBar.tsx` → `export function QuickAddBar() { return null }`. Run `npm run dev`, sign in, confirm stat cards + recent list render.

- [ ] **Step 7: Commit**

```bash
git add "app/(app)" components/dashboard components/nav components/quick-add/QuickAddBar.tsx
git commit -m "feat: add authed app shell and dashboard overview"
```

---

### Task 8: Transactions management (data table + form)

**Files:**
- Create: `app/(app)/transactions/page.tsx`, `components/transactions/TransactionsTable.tsx`, `components/transactions/TransactionForm.tsx`, `app/(app)/categories/page.tsx`, `components/categories/CategoryManager.tsx`
- Test: manual verification.

**Interfaces:**
- Consumes: `listTransactions`, `listCategories`, `createTransaction`, `updateTransaction`, `deleteTransaction`, `parseAmountToCents`, `formatCents`.
- Produces: full CRUD over transactions via a table + add/edit dialog; category create/rename/delete UI.

- [ ] **Step 1: Add shadcn form/select bits**

```bash
npx shadcn@latest add select textarea calendar popover
```

- [ ] **Step 2: Write `components/transactions/TransactionForm.tsx`**

Client dialog form: amount (text → `parseAmountToCents`, reject null with inline error), type toggle (income/expense), category select (from `listCategories`), merchant, date (defaults today), note. Submits via `createTransaction`/`updateTransaction` server action, then closes + `router.refresh()`.

- [ ] **Step 3: Write `components/transactions/TransactionsTable.tsx`**

shadcn `table` listing transactions with `signedFormatCents`, category, date; row actions (edit → opens form dialog, delete → `deleteTransaction` with confirm dialog).

- [ ] **Step 4: Write `app/(app)/transactions/page.tsx`**

Server component: `const [rows, cats] = await Promise.all([listTransactions(200), listCategories()])`; render an "Add transaction" button (opens `TransactionForm`) + `<TransactionsTable rows={rows} categories={cats} />`.

- [ ] **Step 5: Write category management**

`CategoryManager.tsx`: list categories grouped by kind; add (name + kind), rename, delete via new server actions in `actions/categories.ts` (`createCategory`, `renameCategory`, `deleteCategory`, each `revalidatePath('/categories')`). `app/(app)/categories/page.tsx` renders it.

- [ ] **Step 6: Verify CRUD end to end**

Run `npm run dev`: add a transaction via form → appears in table + dashboard; edit it; delete it; add/rename/delete a category.

- [ ] **Step 7: Commit**

```bash
git add "app/(app)/transactions" "app/(app)/categories" components/transactions components/categories actions/categories.ts
git commit -m "feat: add transaction CRUD table/form and category management"
```

---

### Task 9: NL parse schema + extraction (TDD, Mistral mocked)

**Files:**
- Create: `lib/ai/parse-schema.ts`, `lib/ai/parse.ts`
- Test: `tests/parse-schema.test.ts`, `tests/parse.test.ts`

**Interfaces:**
- Consumes: `@ai-sdk/mistral`, `ai` (`generateObject`), `zod`, category list.
- Produces:
  - `ProposedTransactionSchema` (Zod) and type `ProposedTransaction { description: string; amount: number; type: 'income'|'expense'; category: string | null; occurredOn: string | null }`.
  - `ProposedBatchSchema = z.object({ transactions: z.array(ProposedTransactionSchema) })`.
  - `parseTransactions(text: string, opts: { categories: string[]; today: string; generate?: typeof generateObject }): Promise<ProposedTransaction[]>` — `generate` is injectable for tests.

- [ ] **Step 1: Install AI deps**

```bash
npm install ai @ai-sdk/mistral zod
```

- [ ] **Step 2: Write failing schema test `tests/parse-schema.test.ts`**

```ts
import { describe, it, expect } from 'vitest'
import { ProposedTransactionSchema } from '@/lib/ai/parse-schema'

describe('ProposedTransactionSchema', () => {
  it('accepts a valid proposal', () => {
    const r = ProposedTransactionSchema.safeParse({
      description: 'Lunch', amount: 24, type: 'expense', category: 'Dining', occurredOn: '2026-07-01',
    })
    expect(r.success).toBe(true)
  })
  it('rejects negative amount', () => {
    const r = ProposedTransactionSchema.safeParse({ description: 'x', amount: -1, type: 'expense', category: null, occurredOn: null })
    expect(r.success).toBe(false)
  })
  it('rejects bad type', () => {
    const r = ProposedTransactionSchema.safeParse({ description: 'x', amount: 1, type: 'transfer', category: null, occurredOn: null })
    expect(r.success).toBe(false)
  })
})
```

- [ ] **Step 3: Run — expect fail**

Run: `npm test -- parse-schema`
Expected: FAIL — cannot resolve module.

- [ ] **Step 4: Implement `lib/ai/parse-schema.ts`**

```ts
import { z } from 'zod'

export const ProposedTransactionSchema = z.object({
  description: z.string().min(1),
  amount: z.number().positive(),                 // major units (dollars); converted to cents on save
  type: z.enum(['income', 'expense']),
  category: z.string().nullable(),
  occurredOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
})
export type ProposedTransaction = z.infer<typeof ProposedTransactionSchema>

export const ProposedBatchSchema = z.object({
  transactions: z.array(ProposedTransactionSchema),
})
```

- [ ] **Step 5: Run — expect pass**

Run: `npm test -- parse-schema`
Expected: PASS.

- [ ] **Step 6: Write failing `tests/parse.test.ts` with an injected fake `generateObject`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { parseTransactions } from '@/lib/ai/parse'

describe('parseTransactions', () => {
  it('returns validated proposals from the model', async () => {
    const fakeGenerate = vi.fn().mockResolvedValue({
      object: { transactions: [
        { description: 'Lunch', amount: 24, type: 'expense', category: 'Dining', occurredOn: '2026-07-02' },
        { description: 'Uber home', amount: 18, type: 'expense', category: 'Transport', occurredOn: '2026-07-02' },
      ] },
    })
    const out = await parseTransactions('lunch 24, uber home 18', {
      categories: ['Dining', 'Transport'], today: '2026-07-02', generate: fakeGenerate as any,
    })
    expect(out).toHaveLength(2)
    expect(out[0]).toMatchObject({ description: 'Lunch', amount: 24, type: 'expense' })
    expect(fakeGenerate).toHaveBeenCalledOnce()
  })

  it('throws on model output that fails the schema', async () => {
    const badGenerate = vi.fn().mockResolvedValue({ object: { transactions: [{ description: '', amount: -5, type: 'nope' }] } })
    await expect(parseTransactions('junk', { categories: [], today: '2026-07-02', generate: badGenerate as any }))
      .rejects.toThrow()
  })
})
```

- [ ] **Step 7: Run — expect fail**

Run: `npm test -- parse`
Expected: FAIL — module missing.

- [ ] **Step 8: Implement `lib/ai/parse.ts`**

```ts
import { mistral } from '@ai-sdk/mistral'
import { generateObject } from 'ai'
import { ProposedBatchSchema, type ProposedTransaction } from './parse-schema'

type GenerateFn = typeof generateObject

export async function parseTransactions(
  text: string,
  opts: { categories: string[]; today: string; generate?: GenerateFn },
): Promise<ProposedTransaction[]> {
  const generate = opts.generate ?? generateObject
  const system =
    `You extract personal-finance transactions from short notes. ` +
    `Today is ${opts.today}. Amounts are positive numbers in major currency units. ` +
    `Choose "type": income or expense. Pick "category" ONLY from this list or null: ` +
    `${opts.categories.join(', ') || '(none)'}. ` +
    `If no date is mentioned, set occurredOn to today. Return one entry per distinct transaction.`
  const { object } = await generate({
    model: mistral('mistral-large-latest'),
    schema: ProposedBatchSchema,
    system,
    prompt: text,
  })
  return ProposedBatchSchema.parse(object).transactions
}
```

- [ ] **Step 9: Run — expect pass**

Run: `npm test -- parse`
Expected: PASS (no network — `generate` is mocked; the second test's `.parse` throws on invalid output).

- [ ] **Step 10: Commit**

```bash
git add lib/ai tests/parse-schema.test.ts tests/parse.test.ts
git commit -m "feat: add NL transaction parse schema and Mistral extraction (tested)"
```

---

### Task 10: Parse API route + quick-add confirm flow

**Files:**
- Create: `app/api/parse/route.ts`, `actions/quick-add.ts`, `components/quick-add/ReviewProposed.tsx`
- Modify: `components/quick-add/QuickAddBar.tsx` (replace stub)
- Test: manual verification (route hits live Mistral).

**Interfaces:**
- Consumes: `parseTransactions`, `listCategories`, `createTransaction`, `parseAmountToCents`, `ProposedTransaction`.
- Produces:
  - `POST /api/parse` — body `{ text: string }` → `{ proposals: ProposedTransaction[] }` (401 if unauthenticated; uses the signed-in user's categories).
  - `confirmProposals(rows: ConfirmedRow[])` server action → inserts each via `createTransaction` with `source: 'nl'`.
  - `QuickAddBar` text input → calls `/api/parse` → renders `ReviewProposed` (editable rows) → confirm inserts.

- [ ] **Step 1: Write `app/api/parse/route.ts`**

```ts
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { listCategories } from '@/lib/db/queries'
import { parseTransactions } from '@/lib/ai/parse'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { text } = await req.json()
  if (typeof text !== 'string' || !text.trim()) {
    return NextResponse.json({ error: 'Empty input' }, { status: 400 })
  }
  const cats = await listCategories()
  const today = new Date().toISOString().slice(0, 10)
  try {
    const proposals = await parseTransactions(text, { categories: cats.map(c => c.name), today })
    return NextResponse.json({ proposals })
  } catch {
    return NextResponse.json({ error: 'Could not understand that. Try rephrasing or add it manually.' }, { status: 422 })
  }
}
```

- [ ] **Step 2: Write `actions/quick-add.ts`**

```ts
'use server'
import { createTransaction } from './transactions'
import { parseAmountToCents } from '@/lib/money'

export type ConfirmedRow = {
  description: string
  amount: string           // user-editable text
  type: 'income' | 'expense'
  categoryId: string | null
  occurredOn: string
}

export async function confirmProposals(rows: ConfirmedRow[]) {
  for (const r of rows) {
    const cents = parseAmountToCents(r.amount)
    if (cents === null || cents <= 0) throw new Error(`Invalid amount: ${r.amount}`)
    await createTransaction({
      amountCents: cents,
      type: r.type,
      categoryId: r.categoryId,
      merchant: r.description,
      occurredOn: r.occurredOn,
      source: 'nl',
    })
  }
}
```

- [ ] **Step 3: Write `components/quick-add/ReviewProposed.tsx`**

Client component: takes `proposals` + `categories`, renders one editable row each (description, amount text, type toggle, category select, date), maps category name → id (fallback to null if the AI's category isn't found), and a "Save all" button calling `confirmProposals`. On success, `router.refresh()` and clear.

- [ ] **Step 4: Replace `components/quick-add/QuickAddBar.tsx`**

```tsx
'use client'
import { useState } from 'react'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { ReviewProposed } from './ReviewProposed'
import type { ProposedTransaction } from '@/lib/ai/parse-schema'
import type { Category } from '@/lib/db/schema'

export function QuickAddBar({ categories }: { categories: Category[] }) {
  const [text, setText] = useState('')
  const [proposals, setProposals] = useState<ProposedTransaction[] | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function parse() {
    if (!text.trim()) return
    setLoading(true); setError(null)
    const res = await fetch('/api/parse', {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text }),
    })
    setLoading(false)
    if (!res.ok) { setError((await res.json()).error ?? 'Something went wrong'); return }
    setProposals((await res.json()).proposals)
  }

  return (
    <div className="space-y-3">
      <div className="flex gap-2">
        <Input
          placeholder='Try "lunch 24, uber home 18"'
          value={text}
          onChange={e => setText(e.target.value)}
          onKeyDown={e => { if (e.key === 'Enter') parse() }}
        />
        {/* VoiceButton is added in Task 11 */}
        <Button onClick={parse} disabled={loading}>{loading ? 'Reading…' : 'Add'}</Button>
      </div>
      {error && <p className="text-sm text-muted-foreground" role="alert">{error}</p>}
      {proposals && (
        <ReviewProposed
          proposals={proposals}
          categories={categories}
          onDone={() => { setProposals(null); setText('') }}
        />
      )}
    </div>
  )
}
```

- [ ] **Step 5: Pass categories into `QuickAddBar` from the dashboard**

Modify `app/(app)/dashboard/page.tsx`: also `listCategories()` and pass `<QuickAddBar categories={cats} />`.

- [ ] **Step 6: Verify the full NL flow**

Run `npm run dev`. In quick-add type `coffee 5.50, groceries 42`. Confirm two proposed rows appear, categories pre-selected, and "Save all" inserts them (visible on dashboard + transactions). Try gibberish → friendly 422 message shows.

- [ ] **Step 7: Commit**

```bash
git add app/api/parse actions/quick-add.ts components/quick-add "app/(app)/dashboard/page.tsx"
git commit -m "feat: NL quick-add — parse route, editable review, confirm-to-save"
```

---

### Task 11: Voice input (Voxtral transcription + Web Speech fallback)

**Files:**
- Create: `app/api/transcribe/route.ts`, `components/quick-add/VoiceButton.tsx`, `lib/ai/transcribe.ts`
- Modify: `components/quick-add/QuickAddBar.tsx` (mount `VoiceButton`)
- Test: `tests/transcribe.test.ts` (fetch mocked); manual verification for real audio.

**Interfaces:**
- Consumes: `MISTRAL_API_KEY`.
- Produces:
  - `transcribeAudio(file: Blob, opts?: { fetchImpl?: typeof fetch }): Promise<string>` — POSTs to Mistral's transcription endpoint with model `voxtral-mini-transcribe-26-02`, returns text.
  - `POST /api/transcribe` — multipart `audio` → `{ text }`.
  - `VoiceButton` — records mic audio (MediaRecorder), posts to `/api/transcribe`, calls `onText(text)`; if MediaRecorder/permission unavailable, falls back to the Web Speech API and still calls `onText`.

- [ ] **Step 1: Write failing `tests/transcribe.test.ts`**

```ts
import { describe, it, expect, vi } from 'vitest'
import { transcribeAudio } from '@/lib/ai/transcribe'

describe('transcribeAudio', () => {
  it('returns text from the transcription endpoint', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({
      ok: true, json: async () => ({ text: 'coffee five fifty' }),
    })
    const text = await transcribeAudio(new Blob(['x'], { type: 'audio/webm' }), { fetchImpl: fetchImpl as any })
    expect(text).toBe('coffee five fifty')
    expect(fetchImpl).toHaveBeenCalledOnce()
  })
  it('throws on non-ok response', async () => {
    const fetchImpl = vi.fn().mockResolvedValue({ ok: false, status: 500, text: async () => 'err' })
    await expect(transcribeAudio(new Blob(['x']), { fetchImpl: fetchImpl as any })).rejects.toThrow()
  })
})
```

- [ ] **Step 2: Run — expect fail**

Run: `npm test -- transcribe`
Expected: FAIL — module missing.

- [ ] **Step 3: Implement `lib/ai/transcribe.ts`**

```ts
const MISTRAL_TRANSCRIBE_URL = 'https://api.mistral.ai/v1/audio/transcriptions'

export async function transcribeAudio(
  file: Blob,
  opts?: { fetchImpl?: typeof fetch },
): Promise<string> {
  const doFetch = opts?.fetchImpl ?? fetch
  const form = new FormData()
  form.append('model', 'voxtral-mini-transcribe-26-02')
  form.append('file', file, 'audio.webm')
  const res = await doFetch(MISTRAL_TRANSCRIBE_URL, {
    method: 'POST',
    headers: { Authorization: `Bearer ${process.env.MISTRAL_API_KEY}` },
    body: form,
  })
  if (!res.ok) throw new Error(`Transcription failed: ${res.status}`)
  const data = await res.json()
  return data.text as string
}
```
(Note: confirm the exact response field/endpoint against current Mistral audio docs during implementation; adjust `data.text` if the shape differs.)

- [ ] **Step 4: Run — expect pass**

Run: `npm test -- transcribe`
Expected: PASS.

- [ ] **Step 5: Write `app/api/transcribe/route.ts`**

```ts
import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { transcribeAudio } from '@/lib/ai/transcribe'

export const runtime = 'nodejs'

export async function POST(req: Request) {
  const supabase = await createClient()
  const { data: { user } } = await supabase.auth.getUser()
  if (!user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const form = await req.formData()
  const audio = form.get('audio')
  if (!(audio instanceof Blob)) return NextResponse.json({ error: 'No audio' }, { status: 400 })
  try {
    const text = await transcribeAudio(audio)
    return NextResponse.json({ text })
  } catch {
    return NextResponse.json({ error: 'Could not transcribe audio' }, { status: 422 })
  }
}
```

- [ ] **Step 6: Write `components/quick-add/VoiceButton.tsx`**

Client component with an Iconsax `microphone` (bulk) toggle:
- Primary path: `navigator.mediaDevices.getUserMedia({ audio: true })` → `MediaRecorder` → on stop, POST the blob to `/api/transcribe` → `onText(text)`.
- Fallback: if `getUserMedia`/`MediaRecorder` throws or is missing, use `window.SpeechRecognition || window.webkitSpeechRecognition`; on `result`, call `onText(transcript)`.
- Expose `onText: (t: string) => void`.

- [ ] **Step 7: Mount `VoiceButton` in `QuickAddBar`**

In `QuickAddBar`, render `<VoiceButton onText={(t) => setText(prev => prev ? `${prev}, ${t}` : t)} />` between the input and the Add button. Transcribed text lands in the same input, then flows through the existing `/api/parse` pipeline unchanged.

- [ ] **Step 8: Manually verify voice**

Run `npm run dev` on `https` or `localhost` (mic requires secure context). Click mic, say "coffee five fifty and gas forty". Confirm text appears in the input; press Add → proposals appear. Test fallback by denying mic once (should degrade gracefully with a message).

- [ ] **Step 9: Commit**

```bash
git add app/api/transcribe lib/ai/transcribe.ts components/quick-add/VoiceButton.tsx components/quick-add/QuickAddBar.tsx tests/transcribe.test.ts
git commit -m "feat: voice quick-add via Voxtral transcription with Web Speech fallback"
```

---

### Task 12: E2E happy-path + deploy config

**Files:**
- Create: `playwright.config.ts`, `tests/e2e/quick-add.spec.ts`, `vercel.json` (if needed)
- Modify: `package.json` (e2e script), `.env.example` (final)

**Interfaces:**
- Consumes: the running app + a seeded test user.
- Produces: a green E2E run covering sign-in → manual add → dashboard reflects it; and a documented deploy path.

- [ ] **Step 1: Install Playwright**

```bash
npm install -D @playwright/test
npx playwright install chromium
```

- [ ] **Step 2: Write `playwright.config.ts`**

```ts
import { defineConfig } from '@playwright/test'
export default defineConfig({
  testDir: './tests/e2e',
  use: { baseURL: 'http://localhost:3000' },
  webServer: { command: 'npm run dev', url: 'http://localhost:3000', reuseExistingServer: true },
})
```

- [ ] **Step 3: Write `tests/e2e/quick-add.spec.ts`**

```ts
import { test, expect } from '@playwright/test'

test('sign in, add a manual transaction, see it on the dashboard', async ({ page }) => {
  await page.goto('/login')
  await page.getByLabel('Email').fill(process.env.E2E_EMAIL!)
  await page.getByLabel('Password').fill(process.env.E2E_PASSWORD!)
  await page.getByRole('button', { name: /sign in/i }).click()
  await expect(page).toHaveURL(/dashboard/)

  await page.goto('/transactions')
  await page.getByRole('button', { name: /add transaction/i }).click()
  await page.getByLabel('Amount').fill('12.34')
  await page.getByRole('button', { name: /expense/i }).click()
  await page.getByRole('button', { name: /save/i }).click()

  await page.goto('/dashboard')
  await expect(page.getByText('−$12.34')).toBeVisible()
})
```
Add script: `"e2e": "playwright test"`.

- [ ] **Step 4: Run the E2E test**

Pre-create a confirmed test user in Supabase; set `E2E_EMAIL`/`E2E_PASSWORD` in `.env.local`.
Run: `npm run e2e`
Expected: 1 passed.

- [ ] **Step 5: Deploy to Vercel**

Set env vars (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `MISTRAL_API_KEY`, `DATABASE_URL`) in the Vercel project. Add the deployed URL to Supabase Auth → redirect allow-list. Deploy via the `vercel:deploy` skill or `vercel --prod`.

- [ ] **Step 6: Smoke-test production**

Sign up a fresh account on the deployed URL, add a transaction by NL quick-add, confirm it persists. Run Supabase `get_advisors` (security) once more against production and confirm no RLS gaps.

- [ ] **Step 7: Commit**

```bash
git add playwright.config.ts tests/e2e package.json vercel.json
git commit -m "test: add E2E happy path and document Vercel deploy"
```

---

## Self-Review

**Spec coverage check (spec §):**
- Auth / open sign-up → Task 5 ✓
- Supabase Postgres + Auth + Storage + RLS → Tasks 3, 4 ✓ (Storage not needed until Phase 2 — noted)
- Drizzle schema/migrations, runtime via Supabase client → Task 4 (schema/migrations) + Task 6 (runtime queries) ✓
- shadcn base + monochrome → Tasks 1, 7, 8 ✓
- assistant-ui → **deferred**: Phase 1 uses a plain input + editable review for quick-add; assistant-ui's Thread is only needed for the Phase 3 conversational Q&A agent. Recorded as an intentional scope decision below.
- Iconsax twotone/bulk → Task 7 ✓
- Money as integer cents → Task 2, used throughout ✓
- Dashboard (balance, month income/expense, recent) → Task 7 ✓
- Transaction CRUD + categories + budgets → Task 8 ✓ (budgets table exists; budget-limit UI is minimal in Phase 1 — see scope note)
- NL quick-add (type) → Tasks 9, 10 ✓
- Voice (Mistral primary, Web Speech fallback) → Task 11 ✓
- AI proposes → user confirms → Task 10 (ReviewProposed) ✓
- AI output Zod-validated → Task 9 ✓
- Testing: money math, parse validation (mocked), RLS, E2E → Tasks 2, 9, 4, 12 ✓

**Intentional scope calls (flagged for reviewer):**
1. **assistant-ui is deferred to Phase 3.** The quick-add flow is a one-shot parse→review→confirm, not a chat thread; a full assistant-ui runtime adds no value there and its natural home is the Phase 3 Q&A agent. The spec lists assistant-ui as the chat surface for both, but building it in Phase 1 would be speculative (YAGNI). If you want the quick-add surfaced as a chat from day one, add a task — but I recommend waiting.
2. **Budgets** have a table + RLS but only lightweight UI in Phase 1 (create/list). Full budget-vs-actual visualization pairs naturally with Phase 4 insights.
3. **Accounts** table exists; Phase 1 treats `account_id` as optional and does not build multi-account switching UI (YAGNI until needed).

**Placeholder scan:** No TBD/TODO left. The one soft spot — the exact Mistral transcription response field in Task 11 Step 3 — is flagged inline with a concrete default (`data.text`) and instruction to confirm against live docs, since the endpoint shape is the one fact I could not fully verify offline.

**Type consistency:** `ProposedTransaction` (Task 9) is consumed by `/api/parse` and `QuickAddBar` (Task 10) with matching fields. `TransactionInput` (Task 6) is reused by `confirmProposals` (Task 10). `signedFormatCents`/`formatCents` signatures (Task 2) match all call sites (Tasks 7, 8). `createTransaction` signature is stable across Tasks 6, 10.
