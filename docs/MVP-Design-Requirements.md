# MVP Design Requirements — for the UI/design co-founder
## AI Money Coach for Nigeria (working name: TBD)

**Version 1.0 · 3 July 2026 · Standalone brief — you do NOT need to read the full PRD to start.**
Everything you need to design and build the MVP frontend is here. Backend is being built in parallel;
this doc + the API contract (§4) is your contract with it. Questions → ask; don't guess on money behavior.

---

## 0. What you're building, in one paragraph

A **Progressive Web App (PWA)** — mobile-first, installable, works on mid-range Android with spotty data.
It's an **AI money coach**, not a budgeting app: users capture spending with almost zero effort (paste a
bank SMS, snap a receipt, or speak), and the app shows them where money goes, what tax they owe, and whether
they're growing — in a calm, trustworthy, non-nagging way. Tech: **Next.js + shadcn/ui**, strict monochrome.

---

## 1. Design principles (the soul of it — read twice)

1. **Wealth-forward, never budget-policing.** Every screen answers "am I okay / am I growing?" before "what
   did I spend?". Never open on red overspending alarms.
2. **Zero cognitive load.** Default state is "nothing to do." Surface an action only when a decision is
   genuinely needed (a low-confidence item to confirm, a nudge). No data-entry chores.
3. **Trust through clarity.** It's people's money. Every number traces to its source (which SMS/receipt made
   it). Show honest uncertainty ("we think this is Transport — right?") rather than confident wrong guesses.
4. **Mobile-first, thumb-first.** One-handed, on a Lagos bus, on 3G. Primary actions bottom-anchored.
   Optimistic UI (show it instantly, sync in background). Graceful offline + loading states.
5. **Local & human.** Naira-native formatting (₦1,234.56). Culturally aware: family support ("black tax")
   and savings groups (ajo/esusu) are respected and planned-for, never scolded as "overspending."

---

## 2. Visual system

**Palette — strict black & white monochrome. No accent color.**
- Light: near-black `#0A0A0A` text on white. Dark mode: invert. One gray for muted text. Hairline borders.
- **Money direction is shown by sign + weight + icon, NEVER color.** Income = `+` with an up icon; expense =
  `−` (U+2212) with a down icon. NO green/red. This is deliberate and distinctive — keep it disciplined.

**Typography:** one clean sans (e.g. Geist/Inter). Money uses large, confident numerals. Clear hierarchy.

**Icons:** **Iconsax**, `twotone` and `bulk` variants only. Both get their second tone from *opacity*, not
color — so they stay monochrome and invert cleanly in dark mode. Pick one variant per context and stay consistent.

**Components:** **shadcn/ui** (you own the code; restyle to the monochrome tokens). Generous whitespace,
editorial feel. Think "premium fintech, stripped to black and white," not "colorful budgeting app."

**What the UI must NOT do:** require manual categorization as the primary flow; use green/red for money;
open on warnings/guilt; show raw AI errors or low-confidence guesses as if they were facts.

---

## 3. Screens (the MVP set)

Each screen lists purpose, key elements, and which API feeds it (see §4 for shapes). ⭐ = paid-gated.

### 3.1 Onboarding
- **Purpose:** get to the "aha" (first transaction parsed live) in under a minute.
- **Elements:** sign up (email/password via Supabase); pick country (default Nigeria) + currency (default ₦);
  connect a capture channel — the fastest is "paste your last bank SMS" → show it parse into a clean
  transaction **live**. Minimal fields. No long forms (long onboarding is the #1 drop-off cause).
- **API:** Supabase auth; `POST /api/ingest/text`.

### 3.2 Home / Coach dashboard (the heart)
- **Purpose:** answer "am I okay / growing?" at a glance.
- **Elements:** current position (balance across wallets); this-month income vs expense as **neutral shapes,
  not red alarms**; goal progress; **1–2 coach insight cards** ("You've spent ₦X on transport, 12% less than
  last month — on track"); one prominent **capture affordance** (mic + camera + paste), thumb-reachable.
- **API:** `GET /api/insights/summary`, `GET /api/insights/coach`, `GET /api/goals`.

### 3.3 Quick capture (used everywhere)
- **Purpose:** the zero-friction input. One surface for **text / voice / photo**.
- **Elements:** text box ("paste SMS or type 'lunch 2500'"), mic button (tap-to-speak), camera (snap receipt).
  After capture → show the AI's **proposed transaction(s)** for review; user confirms or edits. **Low-confidence
  items are clearly flagged** ("Not sure about this one — confirm?"). High-confidence may auto-save with an
  easy undo.
- **API:** `POST /api/ingest/text|receipt|voice` → returns proposals; `POST /api/transactions/confirm`.

### 3.4 Transactions
- **Purpose:** the full record, trustworthy and traceable.
- **Elements:** list grouped by day; each row shows amount (signed, by weight+icon), category, counterparty,
  and **its source** (SMS/receipt/voice badge). **Self-transfers and duplicates are visibly merged/de-emphasized
  — never double-counted.** Tap a row → detail + edit + recategorize (recategorizing teaches the system).
  Filter/search.
- **API:** `GET /api/transactions`, `PATCH /api/transactions/:id`.

### 3.5 Insights / Coach ⭐ (partly paid)
- **Purpose:** the "understand + plan" surface.
- **Elements:** spend-by-category (over time); month-end projection ("at this rate, ₦X by month-end");
  subscription/leak detection ⭐ ("₦X/mo on idle subscriptions"); FX intelligence ⭐ (₦-value of your $,
  convert-now-vs-later — **information only**); budgets as *gentle guides*, not policing.
- **API:** `GET /api/insights/by-category`, `/over-time`, `/projection`, `/leaks` ⭐, `/fx` ⭐.

### 3.6 Tax ⭐ (paid)
- **Purpose:** reduce tax anxiety; the paid wedge.
- **Elements:** estimated tax owed (Nigeria Tax Act 2025); deductible expenses with **₦ saved**; a clear
  **"estimate, not professional advice" disclaimer**. Framed as "handled / protected." No filing-as-agent.
- **API:** `GET /api/tax/estimate` ⭐.

### 3.7 Grow / Goals
- **Purpose:** the "grow wealth" story — as tracking + behavior, NOT money custody.
- **Elements:** goals with progress bars (non-money targets you set/track); black-tax & ajo/esusu tracking.
  **No auto-save, no deep-links, no moving money** (out of scope — regulatory).
- **API:** `GET/POST/PATCH /api/goals`.

### 3.8 AI Chat (Coach)
- **Purpose:** ask your money anything.
- **Elements:** chat thread (use **assistant-ui**, restyled monochrome). "How much on food last month?",
  "Am I on track for my goal?" Answers cite the underlying numbers. Streaming responses.
- **API:** `POST /api/chat` (streaming).

### 3.9 Settings
- **Purpose:** control.
- **Elements:** capture channels, wallets/accounts (the account registry — label which are yours), currency/
  country, plan (free/paid + upgrade), privacy/data controls, sign out.
- **API:** `GET/PATCH /api/profile`, `GET/POST/PATCH /api/accounts`.

---

## 4. API contract mapping (design ↔ backend)

> **Status:** backend in active build. Endpoints below are the contract; shapes are stable enough to design +
> mock against. I (backend) will publish exact request/response JSON in `docs/API.md` as each route lands, and
> flag any change here. **Money is always integer minor units (kobo): `250000` = ₦2,500.00.** Currency is a
> separate field. Format on the client, never do math on money in the UI.

| Screen | Endpoint(s) | Returns (shape sketch) |
|---|---|---|
| Onboarding/capture | `POST /api/ingest/text\|receipt\|voice` | `{ proposals: Transaction[], autoSaved: Transaction[] }` |
| Confirm proposals | `POST /api/transactions/confirm` | `{ saved: Transaction[] }` |
| Dashboard | `GET /api/insights/summary` | `{ balanceCents, incomeCents, expenseCents, currency, month }` |
| Coach cards | `GET /api/insights/coach` | `{ insights: { text, kind }[] }` |
| Transactions | `GET /api/transactions?from&to&limit` | `{ transactions: Transaction[] }` |
| Edit/recategorize | `PATCH /api/transactions/:id` | `{ transaction: Transaction }` |
| By category | `GET /api/insights/by-category?month` | `{ rows: { category, cents, pct }[] }` |
| Projection | `GET /api/insights/projection` | `{ projectedCents, asOf }` |
| Leaks ⭐ | `GET /api/insights/leaks` | `{ subscriptions: {...}[], wastedCents }` |
| FX ⭐ | `GET /api/insights/fx` | `{ positions: {...}[], rate }` |
| Tax ⭐ | `GET /api/tax/estimate` | `{ estimatedTaxCents, deductibles: {...}[], savedCents, disclaimer }` |
| Goals | `GET/POST/PATCH /api/goals` | `{ goals: Goal[] }` |
| Chat | `POST /api/chat` | streaming text (assistant-ui compatible) |
| Profile/accounts | `GET/PATCH /api/profile`, `/api/accounts` | `{ profile }`, `{ accounts: Account[] }` |

**`Transaction` shape (design against this):**
`{ id, amountCents, currency, direction: 'income'|'expense', category, counterparty, occurredAt, source:
'sms'|'receipt'|'voice'|'whatsapp'|'manual', isTransfer, confidence: 0..1, reviewStatus:
'auto'|'pending'|'confirmed'|'rejected' }`
→ Design uses `direction` for sign/icon, `source` for the badge, `confidence`+`reviewStatus` to decide whether
to show the "confirm this?" treatment, `isTransfer` to visually merge/de-emphasize self-transfers.

---

## 5. Key user flows (the connective tissue)

**Flow A — First run (activation):** Sign up → choose country/currency → "paste your last bank SMS" → watch it
parse live into a clean transaction → confirm → land on dashboard now showing 1 transaction + first insight.
*Goal: aha moment in <60s, zero manual typing.*

**Flow B — Daily capture:** From anywhere, tap capture → paste/speak/snap → see proposal(s) → high-confidence
auto-saved (toast: "✅ ₦4,200 to Chukwudebere — logged. Not you? Fix it."); low-confidence shown for one-tap
confirm. Never more than one decision.

**Flow C — Understand & plan:** Dashboard insight card → tap → Insights screen → see category breakdown +
projection. Hits a paid feature (leaks/FX/tax) → soft paywall (see §6).

**Flow D — Recategorize (teaches the AI):** Transactions → tap a row → change category → save. Copy should
feel like *training your coach*, not fixing a bug. (Backend persists this as learning.)

**Flow E — Upgrade to paid:** Tap a ⭐ feature → paywall sheet explaining the value ("auto-capture + tax +
FX + exports for ₦X/mo") → Paystack checkout → unlocked.

**Flow F — Ask the coach:** Chat tab → type question → streamed answer citing their numbers.

---

## 6. Free vs Paid (what to gate, and how)

**Freemium — permanent free tier, NOT a time-limited trial.**

| | **Free** | **Paid (⭐, ~₦ equivalent of $1.5/mo)** |
|---|---|---|
| Capture | Manual: paste / photo / voice | (Auto-capture "listener" comes in the native app phase — not this PWA) |
| Insights | Basic breakdowns + dashboard | Full insights, **FX intelligence**, **subscription/leak detection** |
| Tax | — | **Tax estimator** + deductibles + ₦ saved |
| History/export | Recent only | **Unlimited history + exports / proof-of-income** |
| Chat | Limited | Full |

**Paywall UX:** soft, not a wall. When a free user taps a ⭐ feature, show a sheet that *demonstrates the
value* (blurred preview of the real insight + one-line benefit + price) → upgrade. Never a hard block with no
context. Frame as "unlock," not "denied."

---

## 7. States designers must not forget

For **every** screen, design these:
- **Empty state.** New user, no transactions: warm, guiding ("Paste your first bank alert to begin"), not a
  sad blank. Empty insights/goals similarly guide the first action.
- **Loading.** Optimistic where possible; skeleton loaders otherwise. Assume slow 3G.
- **Low-confidence / needs-confirm.** The "we think this is X — confirm?" treatment for `confidence` below
  threshold or `reviewStatus: 'pending'`. Distinct but not alarming.
- **Error.** Capture failed / couldn't parse: friendly, recoverable ("Couldn't read that — try again or add
  it manually"). Never expose raw model output or stack traces.
- **Offline.** Show cached data + a subtle "offline, will sync" indicator; queue captures.
- **Duplicate/self-transfer.** Visually merged or de-emphasized so totals are never double-counted.

---

## 8. Out of scope for the MVP UI (don't design these yet)
- Auto-capture notification listener (native-app phase).
- Any money movement / savings / deep-links (regulatory — dropped).
- Multi-currency conversion within one account.
- Other-country localization screens (architecture supports it; UI stays Nigeria-first).

---

*Backend contract lives in `docs/API.md` (published per-endpoint as routes land). Full product context in
`docs/PRD.md`. Design system source of truth is this doc + PRD §10. Ping me on any money-behavior question —
those must be exact.*
