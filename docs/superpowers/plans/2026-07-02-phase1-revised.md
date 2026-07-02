# Phase 1 (Revised) — Implementation Plan: Ingestion + Intelligence Core

> **Supersedes** `2026-07-02-dabere-phase1.md` (built for the old "manual personal tracker" framing).
> Aligns with the validated strategy map + PRD (AI money coach for Nigeria). Not-a-wrapper architecture.
> **For agentic workers:** use superpowers:subagent-driven-development. Build is BACKEND-ONLY (Emmanuel builds UI from the PRD §10 contract).

**Goal:** A backend that ingests money data from SMS/receipt/voice/WhatsApp, understands it in Nigerian
context (self-transfers, dedup, learning categorization), computes money outcomes deterministically, and
exposes clean APIs for the UI — proving "keep more, grow more" on real data.

**Architecture:** Next.js (App Router) on Vercel · Supabase (Postgres + Auth + Storage + RLS + pgvector) ·
Mistral (small model for extraction, larger for coaching; Voxtral for voice; vision for receipts) ·
intelligence lives in the SYSTEM (account registry, dedup, learning, deterministic math) — never the prompt.

## Global Constraints
- TypeScript, Next.js App Router, Node runtime for AI/DB routes.
- **Money = integer minor units (kobo).** Default currency **NGN** (fix from old USD default). Never floats.
- **AI proposes, user confirms.** High-confidence auto-save allowed but reversible; low-confidence → review.
- **RLS on every table** (`auth.uid() = user_id`); runtime via request-scoped Supabase client; `getUser()` gate.
- **Not a wrapper:** model EXTRACTS to a strict schema; our code COMPUTES (cents, budgets, tax, FX, netting).
- **Secrets server-side only.** `MISTRAL_API_KEY` in env, never client/committed. (Test key must be rotated.)
- **AML:** raw captures + transactions are append-only + retained; audit archive; producible in 72h.
- Mistral models: extraction `mistral-small-latest`; voice `voxtral-mini-2602`; TTS returns JSON `{audio_data:base64}`.
- Commits: conventional + `Co-Authored-By: Claude Opus 4.8 (1M context) <noreply@anthropic.com>`.

---

## What already exists (done, keep)
- **T1 scaffold** (Next + shadcn + monochrome tokens + Vitest) ✅
- **T2 money utils** (`lib/money.ts`, string-based cents, 12 tests) ✅ — but generalize currency (kobo/NGN).
- **T3 Supabase clients + auth middleware** (`getUser()` gate, security-reviewed) ✅ — migrate `middleware.ts`→`proxy.ts` (Next 16.2).
- **T4 schema + RLS + seeding** ✅ — but schema needs the deltas below for the new core.

## Schema deltas required (Task R1)
The current schema (profiles, accounts, categories, transactions, budgets, goals) is a foundation. Add:

- `profiles.currency` default **`NGN`** (was USD).
- **`accounts`** → add `institution` (text: "First Bank","Opay","Kuda"…), `account_ref` (masked number/id,
  e.g. "…491"), `is_own` (bool, default true). This is the **account registry** that powers self-transfer netting.
- **`transactions`** → add:
  - `currency` (text, default NGN) + FX fields `original_amount_cents`, `original_currency`, `fx_rate` (nullable) — for USD earners.
  - `direction` already covered by `type`; add `is_transfer` (bool) + `transfer_group_id` (uuid, nullable) to link the two legs of a self-transfer.
  - `source` enum → extend to `['manual','nl','voice','receipt','sms','whatsapp']`.
  - `external_ref` (text, nullable: session id / bank ref) + `dedup_hash` (text) — for cross-source dedup.
  - `confidence` (numeric 0..1, nullable) + `review_status` (enum `['auto','pending','confirmed','rejected']`).
  - `counterparty` (text, nullable).
  - `tax_deductible` (bool, nullable) + `tax_note` (text, nullable).
- **`raw_captures`** (NEW) — append-only audit + learning source: `id, user_id, channel, raw_text, media_path
  (Storage), parsed_transaction_id (nullable), model, confidence, created_at`. AML-friendly, immutable.
- **`category_learning`** (NEW, pgvector) — `id, user_id, embedding vector, merchant_pattern, category_id,
  weight, updated_at`. Enables per-user learning categorization (the moat). Requires `create extension vector`.
- **`fx_rates`** (NEW) — `id, base, quote, rate_cents, source, captured_at` — cached FX so we don't hit APIs per request.
- Enable **`pgvector`** extension via migration.
- Add RLS policies for all new tables (owner-only, same pattern).

---

## Task sequence (backend)

**R1 — Schema deltas + pgvector + RLS.** Apply the deltas above as a new migration; regenerate types; extend
`rls` migration for new tables; controller applies to live Supabase + runs `get_advisors` (security). Test:
RLS isolation on new tables.

**R2 — Extraction schema + prompt library (the intelligence contract).** `lib/ai/schemas.ts` (Zod) for the
canonical `ExtractedTransaction` (direction, amount_cents, currency, occurred_at, counterparty, channel,
external_ref, category, is_self_transfer, confidence, notes). `lib/ai/prompts.ts` — versioned, NG-context
system prompts (decode FIP/CEVA/OPY codes; self-transfer awareness; honest uncertainty). TDD with the real
sample fixtures from the spikes (SMS x3, receipt, voice transcript) as golden tests, Mistral mocked.

**R3 — Mistral client + extraction service.** `lib/ai/extract.ts` — thin, injectable wrapper: text→JSON
(small model), image→JSON (vision), audio→text (Voxtral, handle JSON `{audio_data}` TTS gotcha only on TTS
side). Returns Zod-validated `ExtractedTransaction`. Cheap-model default. Unit-tested with mocks.

**R4 — Account registry + self-transfer netting (NOT-A-WRAPPER core #1).** `lib/intelligence/accounts.ts` +
`lib/intelligence/netting.ts`: given an extracted txn + the user's account registry, decide `is_transfer` and
link legs via `transfer_group_id`; net self-transfers out of income/expense. Pure, deterministic, TDD with the
₦4,200 / ₦10,000 self-transfer fixtures.

**R5 — Cross-source dedup engine (#2).** `lib/intelligence/dedup.ts`: compute `dedup_hash` (external_ref |
amount+timestamp+counterparty window) and merge duplicates arriving via SMS + receipt + WhatsApp. Pure, TDD
with the receipt-matches-SMS fixture (same session id).

**R6 — Deterministic money engine (#4).** `lib/money/*`: extend cents utils to NGN; budget vs actual;
month-end projection; FX conversion using cached `fx_rates`; category rollups. ALL math here, never the LLM. TDD.

**R7 — Ingestion pipeline (glue).** `lib/ingest/pipeline.ts`: raw capture → extract (R3) → netting (R4) →
dedup (R5) → confidence gate (auto-save ≥ threshold, else `pending`) → persist (raw_capture + transaction).
One pipeline for all channels. Integration-tested with mocked extractor over all fixtures.

**R8 — Capture API routes.** `POST /api/ingest/text|sms|paste`, `/api/ingest/receipt` (image), `/api/ingest/voice`
(audio→Voxtral→pipeline). Auth-gated; rate-limited; validate + friendly errors. Returns proposed/auto-saved txns.

**R9 — Learning categorization (#3, moat).** `lib/intelligence/learn.ts`: on user correction, upsert
`category_learning` embedding; on extract, query pgvector for the user's prior pattern to bias category.
Requires an embeddings model. TDD the upsert/lookup logic (embeddings mocked).

**R10 — Analytics/query API (for UI + coach).** `lib/db/queries.ts` + `/api/insights/*`: spend-by-category,
spend-over-time, budget status, projection, FX position, subscription/leak detection, goals progress.
Reads via RLS client. This is the "understand + plan" surface the UI renders.

**R11 — Tax engine (WTP wedge).** `lib/tax/*`: from categorized txns, estimate tax under Nigeria Tax Act 2025
(rates/exemption/deductions — **PENDING deep-research findings**), list deductible items + ₦ saved. TDD once
rules are confirmed.

**R12 — Coach/Q&A API.** `/api/chat` — assistant-ui-compatible endpoint; tool-calling over the query API (R10)
so the LLM answers "how much on food last month?" by calling typed read-only functions (never raw SQL; RLS backstop).

**R13 — Background jobs.** Supabase Edge Functions + pg_cron: recurring-expense detection, FX refresh, nudges,
monthly summaries.

**R14 — E2E + deploy.** Playwright happy path (ingest a sample SMS via API → appears in insights); deploy to
Vercel; production security advisor pass.

---

## Research-blocked / pending (do not build until resolved)
- **R11 Tax engine** — needs Tax Act 2025 rates/deductions/filing specifics (deep-research in flight).
- **Savings deep-link/referral** — needs PiggyVest/Cowrywise API/affiliate reality (deep-research in flight).
- **Regulatory confirmation** — lawyer sign-off that parse-only + advice-only stays license-free before monetizing.
- **Bank format library** — collect more banks' alert formats (GTB, Access, Zenith, UBA, Kuda, PalmPay, Moniepoint).

## Sequencing note
R1–R8 are build-ready now (proven by the spikes) and form the ingestion+intelligence spine. R9–R10 follow.
R11–R13 layer WTP features once research lands. R14 closes Phase 1. Each task keeps the SDD loop
(implementer → task review → fix → ledger).
