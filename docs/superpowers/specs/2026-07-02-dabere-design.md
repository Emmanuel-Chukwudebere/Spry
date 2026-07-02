# Personal Finances App — Design Spec

**Date:** 2026-07-02
**Status:** Approved design → ready for implementation planning
**Author:** Emmanuel + Claude

> **Name: UNDECIDED / TBD.** Do not bake a product name into code, UI copy, or configs yet —
> use neutral identifiers (repo folder, package name `app`). Rejected so far: *Ledger*
> (Ledger SAS trademark), *Cove* (all .com variants taken), *Dabere* (set aside by owner).
> An Igbo-language direction was explored; several money-meaning Igbo `.com`s are available
> if we revisit. Naming is decoupled from the build — pick before public launch, not before code.

## 1. Purpose

A web-based personal **finances** app (income + expense) with a Mistral-powered AI/agent layer.

**Primary job-to-be-done:** help people **understand their expenses and plan well** —
know where money goes, see it clearly, and calculate/plan ahead. Tracking and the AI layer
serve that goal; they are the means, not the end. Backend priorities that follow from this:
strong **spending breakdowns** (by category and over time), **budgets**, and forward-looking
**planning math** (e.g. "at this rate, you'll spend X by month-end").

Built as a **real tool the owner uses day-to-day** — low-friction entry, accuracy, privacy —
and multi-tenant (open sign-up) so it can grow into a product without a rewrite.

The differentiator is the AI layer: capturing and understanding money should feel like
talking to a person, not filling out forms.

## 2. Success Criteria

- Owner can capture a transaction in **under 5 seconds** by typing OR speaking natural language.
- Money math is always correct (integer cents, never floats).
- A user can **only ever** access their own data — enforced at the database level (RLS).
- The AI **never** writes to the database directly; it proposes, the user confirms.
- Deployable to Vercel with a clean, distinctive monochrome UI.

## 3. Stack

| Layer | Choice | Why |
|---|---|---|
| Framework | Next.js (App Router) + TypeScript | Matches existing Vercel tooling |
| Hosting | Vercel | Existing tooling; Cron for Phase 4 |
| DB + Auth + Storage | **Supabase** (Postgres, Auth, Storage, RLS) | One service; RLS gives DB-level tenant isolation; Storage for receipts |
| Schema / migrations | Drizzle | Typed schema definitions + migrations over Supabase Postgres |
| Runtime queries | Supabase client (`@supabase/ssr`) | Executes under the user's auth context so **RLS is enforced** on every read/write |
| UI base | **shadcn/ui + blocks**, Tailwind | Radix primitives, prebuilt blocks per feature, code lives in-repo so it restyles freely to monochrome |
| AI / chat UI | **assistant-ui** (shadcn-compatible) | Threads, streaming, tool-call rendering, message editing for quick-add + Phase 3 Q&A; same primitives + "you own it" model as shadcn |
| Palette | **Strict monochrome** (black & white) | Deliberate editorial aesthetic; not templated |
| AI | **Vercel AI SDK + `@ai-sdk/mistral`** | Streaming, `generateObject` structured output, unified tool-calling |
| Voice | **Mistral audio transcription (primary)** → Web Speech API (fallback) | Higher accuracy on real-world speech (merchants, numbers); browser fallback when offline / for instant capture. Both feed the same NL parse pipeline |

**Model:** Mistral (API key held server-side only, in env vars; never exposed to the browser).

## 4. Visual Design — Monochrome System

- **Mobile-first**: designed for the phone first (most captures happen on mobile),
  then scaled up to tablet/desktop. Thumb-reachable quick-add, large tap targets,
  bottom-anchored primary actions; the sidebar collapses to a bottom nav / drawer on small screens.
- Near-black `#0A0A0A` text on white; **no accent color**.
- Thin hairline borders, generous whitespace, one gray weight for muted text.
- **Income vs expense distinguished by sign + weight + icon (↑/↓, +/−)**, NOT by green/red.
  This keeps the palette coherent and reads as intentional/editorial.
- Full dark-mode support via inversion.
- shadcn blocks are installed then **stripped down to this system** (remove default colors).
- **Icons: Iconsax** — `twotone` and `bulk` variants (via `iconsax-react` or equivalent).
  Both variants derive their two tones from **opacity**, not color: solid near-black
  foreground + a low-opacity (~15–30%) black secondary layer. This gives depth while
  keeping the palette strictly black & white; secondary layers invert cleanly in dark mode.
  Use one variant consistently per context (e.g. `bulk` for nav/primary, `twotone` for inline).

### shadcn blocks used (starting points, restyled)

| Block / component | Source | Used for |
|---|---|---|
| Dashboard | shadcn block | Money overview: stat cards, recent transactions |
| Thread / Composer | **assistant-ui** | NL + voice quick-add surface; Phase 3 Q&A agent |
| Sidebar | shadcn block | App navigation (collapses to bottom nav on mobile) |
| Login / Signup | shadcn block | Auth screens (wired to Supabase) |
| Data table | shadcn block | Full transaction management (sort/filter/paginate) |

Install shadcn blocks via `npx shadcn@latest add <block>`; assistant-ui via its own CLI
(also shadcn-registry based, so components land in-repo and restyle to monochrome).

## 5. Data Model

All tables scoped by `user_id`; **Row-Level Security** enforces isolation at the DB.
Money stored as **integer cents** everywhere.

- `users` — mirrors Supabase auth user (id, email, created_at).
- `accounts` — id, user_id, name, type (cash | card | bank | other), created_at.
- `categories` — id, user_id (null = system default), name, kind (income | expense).
- `transactions` — id, user_id, account_id, amount_cents (int), type (income | expense),
  category_id, merchant, occurred_on (date), note, source (manual | nl | voice | receipt),
  created_at.
- `budgets` — id, user_id, category_id, month (YYYY-MM), limit_cents.

## 6. Features & Phasing

The full product is large; it is built in slices, **each with its own spec + plan**.

### Phase 1 — Core tracker + NL/Voice quick-add (the buildable first slice)
- Supabase auth: open sign-up, login (shadcn auth blocks).
- Dashboard: current balance, this-month income vs expense, recent transactions.
- Transaction CRUD (data-table block) + category & budget management, monthly view.
- **Quick-add bar** — type OR speak natural language ("lunch 24, uber home 18").
  - Voice (primary): record audio → **Mistral audio transcription** → text.
  - Voice (fallback): Web Speech API when offline or for instant capture.
  - Text → Mistral `generateObject` → structured transaction rows (Zod-validated).
  - User **reviews/edits proposed rows, then confirms** before any DB write.
- Voice and text share ONE parse → confirm → save pipeline (voice just produces the text).

### Phase 2 — Receipt / statement ingest
- Upload image / PDF / CSV to Supabase Storage.
- Mistral vision / document parsing → extracted line items → reviewable, then saved.

### Phase 3 — Q&A agent
- Chat (shadcn chat block) over the user's data via **tool-calling**: the LLM calls typed,
  read-only query functions — it never sees raw SQL and cannot touch other users' rows
  (RLS is the backstop). Answers questions like "how much on food last month?".

### Phase 4 — Proactive insights
- Vercel Cron scheduled job: spend spikes, recurring subscriptions, budget alerts,
  monthly summaries surfaced without being asked.

## 7. AI Safety & Error Handling

- **AI proposes, user confirms** — no direct DB writes from model output.
- All AI structured output validated against a **Zod schema** before it is shown.
- All money math server-side, in integer cents.
- AI endpoints rate-limited; graceful fallback to manual entry if Mistral is unavailable.
- RLS is the hard boundary for multi-tenant data access, independent of app logic.
  Runtime queries go through the Supabase client under the user's auth context; Drizzle
  is used for schema definition and migrations only.

## 8. Testing

- Unit: money math; NL-parse → schema validation (Mistral mocked).
- Integration: RLS policies (a user cannot read another user's rows).
- E2E: Playwright happy path (sign up → quick-add → confirm → appears on dashboard).

## 9. Explicitly Out of Scope (v1)

- Bank account linking / Plaid-style aggregation.
- Multi-currency conversion (single currency per user for now).
- Mobile native apps (responsive web only).
- Billing / subscriptions (architecturally multi-tenant, but no payments yet).

## 10. Open Questions / Deferred

- Exact Mistral model IDs and pricing — confirm at implementation via the Mistral docs.
- Whether Phase 3 uses Mistral's Agents API or plain AI SDK tool-calling — decide in Phase 3 spec.
