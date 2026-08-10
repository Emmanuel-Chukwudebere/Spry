# Spry — Email Capture & Onboarding

**Plan doc · 2026-08-10 · authored, NOT yet built.**
Covers two pieces of the first real app release: **inbound email capture** (forward
your bank mail, Spry reads it) and **onboarding** (the context the coach cannot
work without). Read alongside `PRD.md`, `Brand-Language.md` and
`Design-Brief-All-Phases.md`.

Everything below is grounded in what is already in the repo — the ingestion
pipeline (`lib/ingest/pipeline.ts`), the dedup engine (`lib/intelligence/dedup.ts`),
the entitlements map (`lib/billing/entitlements.ts`) and the live DNS. Where a
decision is a judgement call rather than a constraint, it says so.

---

## Part 0 — What already exists, and what is missing

Verified in the repo and against live DNS/Resend on 2026-08-10.

**Exists and is reusable:**

| Thing | Where | Why it matters here |
|---|---|---|
| Ingestion pipeline (extract → netting → dedup → persist) | `lib/ingest/pipeline.ts` | Email is a new *channel* into an existing pipeline, not a new pipeline. |
| `IngestChannel` union | `lib/ingest/pipeline.ts:68` | Already `sms \| whatsapp \| receipt \| voice \| manual \| nl`. Add `email`. |
| `raw_captures.channel` | `0002_intelligence_core.sql:124` | **Free-text column**, not an enum — no migration needed for the audit log. |
| `tx_source` enum | `0000_init.sql:2`, extended in `0002` | Extensible; `'sms'`/`'whatsapp'` were added the same way. |
| Cross-source dedup | `lib/intelligence/dedup.ts` | The load-bearing piece for statements: the same spend arriving as an alert AND a statement line must count once. |
| `autoCapture` feature flag | `lib/billing/entitlements.ts:28` | **Premium-only today.** The natural gate for email. |
| Gate + upgrade payload | `lib/billing/gate.ts` | Returns `{ upgrade_required, feature, currentPlan, requiredPlan }`, which `PaywallSheet` already renders. |
| `PaywallSheet` | `components/states/paywall-sheet.tsx` | Has an `autoCapture` copy entry already written. |
| Signup trigger | `0001_rls.sql:21` | Seeds a profile + 8 default categories. |

**Missing — and each is a prerequisite, not a detail:**

1. **Resend inbound is disabled.** `usespry.xyz` reports
   `capabilities: {"sending":"enabled","receiving":"disabled"}`. Receiving is a
   separate capability that must be enabled per domain.
2. **No PWA manifest and no service worker.** `find` returns nothing for either.
   The landing page's "Install app" CTA therefore has **nothing to install** — the
   `beforeinstallprompt` event never fires without a manifest and a fetch-handling
   service worker.
3. **No app routes.** Only `/` and `/ds` exist. `app/auth/callback/route.ts`
   redirects to `/dashboard`, which does not exist — so today, completing auth is a
   404.
4. **`profiles` has no context columns.** `id, email, currency, country, plan,
   plan_period, plan_renews_at`. Nothing about how the user earns, no onboarding
   state, no email alias. This is exactly the gap onboarding fills.
5. **No `maxGoals`-aware goal creation UI** — the limit exists in entitlements, the
   screen does not.

---

## Part 1 — Inbound email

### 1.1 MX: keep Cloudflare on the apex, give Resend a subdomain

**Live DNS today:**

```
usespry.xyz.     MX  58 route1.mx.cloudflare.net
usespry.xyz.     MX  84 route2.mx.cloudflare.net
usespry.xyz.     MX  53 route3.mx.cloudflare.net
in.usespry.xyz.  — no MX (free)
```

So the apex is already committed to **Cloudflare Email Routing**, which is what
serves `hello@usespry.xyz`. That answers the question directly:

> **Use a subdomain — `in.usespry.xyz` — and point its MX at Resend. Do not touch
> the apex.**

A domain has **one** MX set. Repointing the apex at Resend would take
`hello@usespry.xyz` down with it, and mixing providers on one apex is not
possible. A subdomain gets its own independent MX record, so:

- `usespry.xyz` → Cloudflare → human mail (`hello@`, `support@`) keeps working.
- `in.usespry.xyz` → Resend → machine mail (the per-user aliases) with a webhook.
- Sending stays on the apex (`Spry <hello@usespry.xyz>`), already verified, so
  the confirmation email is untouched.

There is a real alternative worth naming, since Cloudflare is already there:
**Cloudflare Email Routing can forward to a Worker**, which could POST to our API.
I am recommending Resend anyway, for three reasons that matter at this scale:
Resend gives us **attachment retrieval** as a first-class API (statements are
attachments — see §1.4), it is the provider we already authenticate with and
already pay for, and Email Routing's Worker path adds a second runtime to operate
and debug. If attachment handling on Resend ever disappoints, the Worker is the
fallback and the subdomain split makes swapping providers a DNS change rather than
a migration.

**Records to add (Cloudflare DNS, subdomain only):**

```
in.usespry.xyz.   MX    10  <resend inbound host>     ; from Resend's dashboard
in.usespry.xyz.   TXT       "v=spf1 include:… ~all"   ; if Resend asks for it
```

Set the MX record's proxy status to **DNS only** — Cloudflare cannot proxy MX.

### 1.2 The address: a per-user secret alias

Each user gets one unguessable inbound address:

```
u-7f3a9c2e4b1d@in.usespry.xyz
```

**Why the alias is the identity, and the `From:` header is not.** SMTP `From` is
trivially spoofable — there is no authentication on it by default. If Spry
resolved a forwarded email to a user by matching the sender address, then anyone
who knows a user's email could inject transactions into that user's ledger by
forging a header. In a money app that is not a bug, it is a way to lie to someone
about their own finances. The alias inverts it: the **recipient** address carries
the identity, it is a random token nobody can guess, and resolving it is one
indexed lookup.

It also survives real behaviour. Users forward from a work address, a second
Gmail, a spouse's phone. Matching on `From` breaks constantly, and it fails
*closed* — silent data loss, the exact failure mode the waitlist mocks taught us
to hate. An alias always resolves.

**Schema (new migration `0011_email_capture.sql`):**

```sql
-- profiles: the alias + rotation support
alter table profiles add column if not exists inbox_alias text unique;
alter table profiles add column if not exists inbox_alias_rotated_at timestamptz;

-- Fast resolution on every inbound webhook.
create unique index if not exists profiles_inbox_alias_idx
  on profiles (inbox_alias) where inbox_alias is not null;
```

- Generated with a CSPRNG (≥ 12 hex chars ⇒ ~48 bits; guessing is not viable and
  every miss is logged and rate-limited).
- **Rotatable.** If a user forwards their alias into a public thread, they need a
  new one without losing their history — hence `rotated_at` and a nullable column
  rather than deriving the alias from `user_id`. A derived alias could never be
  rotated, which is the argument against the neater-looking option.
- Generated **lazily**, on the onboarding screen that reveals it (§2.4), not in
  `handle_new_user` — the trigger is `SECURITY DEFINER` and already does the
  minimum; adding secret generation to it widens what runs with elevated rights
  for no benefit.

### 1.3 Sender verification: the allowlist

The alias stops *spoofing into someone else's account*. It does not stop a user
being tricked, or an alias leaking. So the first forward from an unrecognised
sender does **not** silently post transactions:

```sql
create table if not exists inbox_senders (
  id             uuid primary key default gen_random_uuid() not null,
  user_id        uuid not null,
  email          text not null,               -- normalised: trimmed, lowercased
  status         text not null default 'pending',  -- pending | trusted | blocked
  first_seen_at  timestamptz default now() not null,
  approved_at    timestamptz,
  unique (user_id, email)
);
```

Flow:

- **`trusted`** → straight into the pipeline.
- **`pending`** → captured to `raw_captures` (append-only, nothing lost) but held
  out of `transactions`; Spry asks in chat: *"Got mail from ada@work.com — is that
  you?"* Approving flips the row to `trusted` and releases the held captures.
- **`blocked`** → dropped, still logged.

The user's own signup email is seeded as `trusted` at alias-generation time, so the
common path has no friction at all.

**Additionally, check the auth results Resend gives us.** If the inbound message
fails SPF/DKIM/DMARC for its claimed sending domain, treat it as `pending`
regardless of allowlist status. A forwarded bank mail legitimately breaks SPF
(the forwarder is not the bank), which is precisely why this gates review rather
than rejecting outright — see `resend:agent-email-inbox`, whose whole subject is
untrusted email triggering actions.

### 1.4 Locked PDFs — and why the copy says "mail", not "statement"

You are right on both counts, and they are connected.

**The copy.** Nigerian banks routinely send *both* transaction alerts (plain HTML
or text, one transaction) and monthly statements (a password-protected PDF, dozens
of transactions). If the UI says "forward your bank statement", users forward the
hardest possible input first, hit a password wall, and conclude the feature is
broken. So the instruction everywhere is:

> **"Forward your bank mail to `u-…@in.usespry.xyz`."**

Per `Brand-Language.md` §5 (never over-promise coverage): "mail" is honest about
accepting anything, sets no expectation that a locked statement will just work,
and the easy case — an alert — succeeds immediately and teaches the habit.

**Handling the lock.** A password-protected PDF cannot be parsed without the
password. There is no way around that, and pretending otherwise would mean
silently dropping the user's data. The honest design is a **first-class state**:

1. Detect encryption on receipt (a PDF's encryption dictionary is readable without
   the password — we can tell it is locked, and tell *which* file, without
   decrypting anything).
2. Store the attachment in Supabase Storage, `raw_captures` row written with
   `status = 'locked'`. **Nothing is lost while we wait.**
3. Ask in chat, naming the file: *"That statement's locked. What's the password?
   Usually your date of birth or the last 4 of your account."* — the hint matters,
   because most users do not know their own bank's convention.
4. Decrypt in memory, extract, then **discard the password**. Do not store it by
   default: a stored statement password is a credential, and Nigerian banks
   commonly derive it from DOB or account digits, so it is a credential that
   unlocks more than one document.
5. Offer "remember this for future statements" as an **explicit, opt-in** choice.
   If accepted, store it in Supabase Vault / an encrypted column — never
   plaintext, never in `raw_captures`.

Failure is bounded and recoverable: three wrong passwords → stop asking, keep the
file, tell the user they can add it later. Never a retry loop on a credential.

```sql
alter table raw_captures add column if not exists status text default 'processed';
  -- processed | locked | pending_sender | failed
alter table raw_captures add column if not exists attachment_count int default 0;
alter table raw_captures add column if not exists message_id text;  -- RFC 5322, for idempotency
```

`message_id` is not decoration: providers retry webhooks, and without an
idempotency key a retry double-posts every transaction in a statement. Unique per
user.

### 1.5 Statements are a different shape from alerts

This is the substantive pipeline work, and it is worth stating plainly because it
is easy to underestimate:

- An **alert** is one message → one transaction. That is what
  `lib/ai/extract.ts` does today.
- A **statement** is one message → *n* transactions, plus an opening and closing
  balance, and it **overlaps history that Spry may already have captured** from
  alerts.

So the email path needs:

1. A **multi-transaction extract** — a new prompt variant in `lib/ai/prompts.ts`
   returning an array, with the statement period and balances. Chunked, because a
   12-month statement will exceed a sane context window.
2. **Dedup against existing transactions**, not just within the batch.
   `lib/intelligence/dedup.ts` exists for exactly this; the statement path is its
   most demanding caller. Getting this wrong doubles a user's spending, which is
   the single most trust-destroying error this app can make.
3. **Balance reconciliation as a free correctness check** — if the extracted
   lines do not sum to (closing − opening), the extraction is wrong and should be
   flagged rather than trusted. Deterministic arithmetic checking a probabilistic
   model is the cheapest quality gate available here, and `lib/money` already owns
   exact cents maths.
4. **Review before save at batch scale.** `ProposalCard` reviews one transaction;
   40 of them cannot each get a card. Needs a summary — *"Found 43 transactions,
   Feb–Mar. 12 are new."* — with drill-down. **New component, not in the DS yet.**

### 1.6 Gating

Email capture gates on the existing **`autoCapture`** feature, which today is
`false` for free/plus/pro and `true` for premium only.

Reusing `autoCapture` rather than adding a flag is deliberate: it is the same
promise ("Spry captures without you typing"), `PaywallSheet` already has its copy
written, and `gate.ts` already returns the upgrade payload the sheet renders. One
API call away from working.

**One recommendation to weigh:** premium-only is a steep gate for the feature that
*demonstrates the core magic*. A free user who never experiences effortless capture
has no reason to upgrade for more of it. Options, in the order I would consider
them:

- **Meter it instead of blocking it** — free tier gets a few forwarded mails a
  month via a new `emailCapturesPerMonth` limit (the `usage_counters` +
  `increment_usage` RPC from `0007` already does exactly this kind of metering).
  The magic is felt; the volume is paid for.
- Keep `autoCapture` premium-only, but let **alerts** through on lower tiers and
  gate **statements** (the expensive, multi-transaction path). Cost tracks value.
- Leave as-is.

I would pick the first. It is your call, and it is a pricing decision rather than
an engineering one — the gate is one line either way.

---

## Part 2 — Onboarding

### 2.1 Two jobs, not one

You asked for both, and they are genuinely different:

- **Intro** — *what is this and why should I care.* The user just installed a PWA
  from a landing page; they have seen the pitch. This is short.
- **Setup** — *the context the coach cannot function without.* This is the part
  that earns its screens, because right now `handle_new_user` gives Spry eight
  generic category names and nothing else. No income shape, no goal, no capture
  channel. A coach with no context can only give generic advice, and generic
  advice is why money apps churn.

**Proposed: 2 intro + 3 setup.** The intro is deliberately shorter than the setup,
which is the opposite of most apps and follows from `Brand-Language.md` §3.7 ("cut
every word that isn't working") — the pitch already landed on the website; do not
re-pitch, just get to work.

### 2.2 Intro (2 screens, skippable)

Both are **skippable** — a returning user reinstalling should not be held. And
both use the animated geometric illustrations discussed separately, since this is
the one place in the app with room for them.

| # | Says | Shows |
|---|---|---|
| 1 | **"You never log a thing."** Forward an alert, snap a receipt, or say it — Spry sorts it. | The capture→sorted transformation, animated. Same story as the hero mock. |
| 2 | **"A coach, not a spreadsheet."** Spry notices what you kept, spots what's leaking, and tells you the next move. | A coach insight arriving with a real figure. |

Two screens, two claims, both drawn from the landing page's own headings so the
site and the app tell one story.

### 2.3 Setup (3 screens, not skippable — each writes real data)

**Screen 1 — How money reaches you.**

The highest-value single question in the app. It maps onto the eight audiences on
the landing page and it changes real behaviour downstream: whether to smooth lumpy
income, whether to set aside tax, whether to expect daily cash, whether to watch
FX.

```
Salary  ·  Trading / selling  ·  Self-employed  ·  Freelance
Student  ·  Side hustle + salary  ·  Earn in foreign currency
```

Multi-select — "freelance + salary" is extremely common and forcing one choice
produces a wrong answer on purpose. Also captures **rough monthly income** as a
band, not an exact figure (bands are answered honestly; exact figures are guessed
or skipped) and **pay rhythm** (monthly / weekly / irregular), which is what
projections need.

```sql
alter table profiles add column if not exists income_shapes text[];
alter table profiles add column if not exists income_band text;   -- e.g. '100k-300k'
alter table profiles add column if not exists pay_rhythm text;    -- monthly|weekly|irregular
```

**Screen 2 — One goal.**

Uses the existing `goals` table as-is (`name`, `target_cents`, `target_date`), and
respects the `maxGoals` entitlement.

Why a goal belongs in onboarding at all: it converts the home screen from a ledger
into *progress*, and it gives the coach something concrete to talk about from day
one. `Brand-Language.md` §2's whole thesis is grow-wealth over budget-police — a
goal is the grow-wealth artefact.

Offer 3–4 presets ("rent", "laptop", "emergency fund", "japa fund") plus custom.
Presets do the work of teaching what a goal is without a paragraph explaining it.

**Screen 3 — Turn on capture (the activation moment).**

Everything before this is setup; this is where the product starts. Reveals the
alias, with a copy button and a "mail it to me" fallback (a long random address is
not typed by hand on a phone):

> **Forward your bank mail here.**
> `u-7f3a9c2e4b1d@in.usespry.xyz`  [Copy]
> Alerts, receipts, statements — anything. Spry reads it and sorts it.

Plus the other channels as equal options (snap a receipt, say it, type it), so a
user who does not want email forwarding still activates.

**Gating note:** if email is premium-gated, this screen must *still* be useful on
free — show the alias as the upgrade path with `PaywallSheet`, but lead with a
channel the user actually has. Ending onboarding on a locked door is the worst
possible first impression. This is the strongest argument for metering rather than
blocking (§1.6).

```sql
-- Onboarding state, so the flow is resumable and never re-shown.
alter table profiles add column if not exists onboarded_at timestamptz;
alter table profiles add column if not exists onboarding_step text;
```

Resumability is not a nicety: this is a PWA on Nigerian mobile networks, and a
flow that loses three screens of answers to a dropped connection will be abandoned
at exactly the moment we have asked for the most effort.

### 2.4 Then: home

Onboarding hands off to a home screen that is **already personalised** by what was
just collected — the goal card showing progress at zero, the income shape deciding
which insight is on top, and an empty state that names the next action rather than
saying "no transactions yet".

---

## Part 3 — PWA prerequisites

The landing page's "Install app" button currently has nothing to install. In
dependency order:

1. **`app/manifest.ts`** — name, short_name, icons (192/512 + maskable),
   `display: "standalone"`, `theme_color`, `background_color`, `start_url`. The
   brand rasters script (`scripts/build-brand-rasters.mjs`) already generates
   icons and extends naturally to these sizes.
2. **A service worker with a `fetch` handler.** Chrome fires
   `beforeinstallprompt` only when a manifest *and* a fetch-handling SW are
   present. Also the offline story — `OfflineBanner` exists in the DS with nothing
   driving it yet.
3. **iOS has no programmatic install.** The landing brief (§0) already specifies
   an "Add to Home Screen" instruction sheet for Safari; that must be built, not
   assumed.
4. **`/dashboard` must exist** — the auth callback redirects there today and it is
   a 404.

---

## Part 4 — Build order

Sequenced so nothing is built on something that does not exist yet, and so the
first shippable slice does not depend on the heaviest piece.

**Phase A — App shell (blocks everything).**
`/dashboard` home route · PWA manifest + service worker · auth flow that lands
somewhere real. Nothing else can be tested without this.

**Phase B — Onboarding.**
Migration `0011` (profile context columns, onboarding state) · 5 screens · goal
creation · handoff to a personalised home. Ships value with zero email work.

**Phase C — Email capture, alerts only.**
Enable Resend receiving on `in.usespry.xyz` · MX records · webhook route ·
alias generation + `inbox_senders` verification · `email` channel through the
existing single-transaction pipeline · gating. This is the *whole magic* on the
easy input.

**Phase D — Statements.**
Multi-transaction extract · chunking · dedup against existing history · balance
reconciliation · locked-PDF flow · the batch-review component. Genuinely the
hardest part, and correctly last.

**Why C before D:** an alert forwarded successfully proves the feature to the user
in one action. Statements are where the correctness risk lives (double-counting a
user's spending), and they deserve to be built when the channel around them is
already known-good.

---

## Open questions — yours to decide

1. **Metering vs. blocking email on free** (§1.6). I recommend metering; it is a
   pricing call, not an engineering one.
2. **Auth method.** Magic link fits an email-centric product and makes the
   `trusted` sender seed trivially correct. Password/OAuth are fine but the
   callback needs building either way.
3. **Storing statement passwords** — opt-in only, per §1.4. Confirm you want the
   option to exist at all; declining it is a legitimate, safer choice.
4. **Whether statements ship in v1 at all**, or land as the first post-launch
   feature. Alerts alone deliver the pitch.
