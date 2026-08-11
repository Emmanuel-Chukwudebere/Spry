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
serves `hello@usespry.xyz`.

#### What I tried, and what the Resend plan actually allows

I attempted to add `in.usespry.xyz` to the Spry Resend account. It was refused:

```
POST /domains {"name":"in.usespry.xyz"}
  -> 403 {"message":"Your plan includes 1 domain. Upgrade to add more."}
```

So the subdomain split is **not available on the current plan**. I then tested
whether receiving could be enabled on the one domain the plan does allow, and it
can — but the record it demands is disqualifying:

```
PATCH /domains/<id> {"capabilities":{"receiving":"enabled"}}  -> 200

  Receiving  MX  name:""  ->  inbound-smtp.us-east-1.amazonaws.com  priority 10
                  ↑ empty name = the APEX
```

Resend wants the MX on **`usespry.xyz` itself**. Adding it would replace the three
Cloudflare MX records and **take `hello@usespry.xyz` down** — the sender the
waitlist confirmation uses. Enabling it also flipped the domain's status from
`verified` to `partially_verified`, because a pending record we will never add sits
against it.

**I reverted it.** The domain is back to `verified` /
`{"sending":"enabled","receiving":"disabled"}`, and I smoke-tested production
afterwards — `POST https://usespry.xyz/api/waitlist` → `200 {"ok":true}` — so the
live waitlist is unaffected. Worth recording that the toggle is destructive to
sending status, in case anyone flips it in the dashboard later.

#### Therefore: Cloudflare Email Routing → Worker

The recommendation inverts. Not because Resend is worse in the abstract — its
attachment API is genuinely nicer — but because the only Resend-shaped option on
this plan is one that breaks outbound mail:

> **Route `in.usespry.xyz` (or a catch-all on the apex) through Cloudflare Email
> Routing to a Worker, which POSTs to `/api/ingest/email`.**

- Cloudflare Email Routing is **already on the apex** and already working, so
  there is nothing to buy and no MX change that risks `hello@`.
- It supports **catch-all** and **per-address** rules, which is exactly what a
  per-user alias scheme needs.
- Email Workers receive the full raw message (`ForwardableEmailMessage`), so
  attachments are reachable — we parse MIME ourselves rather than getting a
  pre-parsed payload. More work than Resend's webhook, and the honest cost of this
  route.
- Sending stays on Resend and on the apex, untouched.

The two other options, named so the choice is on the record: **upgrade Resend**
(then a subdomain works as originally planned, and the parsing is easier), or
**keep the apex on Cloudflare for `hello@` and put a *different* domain on
Resend inbound**. Both cost money for something Cloudflare does for free here.

**Records to add — none for MX.** Email Routing is configured in the Cloudflare
dashboard (Email → Email Routing → Routing rules), not via DNS records we author.
A destination Worker is bound there. If we choose the subdomain form,
`in.usespry.xyz` needs Email Routing enabled on it separately.

**New requirement this creates:** a Cloudflare API token and a `wrangler` deploy
target, since the Worker is a second deployable. `wrangler` 4.120 is available via
`npx`; there is no `CLOUDFLARE_*` credential in `.env.local` yet.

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

**Additionally, check the message's own auth results.** Cloudflare Email Routing
runs SPF/DKIM/DMARC before the Worker sees the message and exposes the outcome in
the headers (`Authentication-Results`). If a message fails for its claimed sending
domain, treat it as `pending` regardless of allowlist status. Note that a
*forwarded* bank mail legitimately breaks SPF — the forwarder is not the bank —
which is exactly why this gates **review** rather than rejecting outright. The
`resend:agent-email-inbox` skill is still the right reference here; its subject is
untrusted email triggering actions, which is provider-independent.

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

**Handling the lock — Spry NEVER asks for the password.**

An earlier draft of this doc proposed asking the user for the statement password in
chat (with a hint: "usually your date of birth or the last 4 of your account"), then
discarding it after decrypting. That was wrong and is struck out.

The hint itself is the giveaway. Nigerian banks derive statement passwords from
**date of birth** or **account digits** — which means the "password" is not a
throwaway document key, it is **PII and a banking credential**, and often the same
secret that authenticates the user elsewhere. A money app that opens a chat box and
asks for it:

- trains users that Spry asks for banking credentials, which is precisely the
  behaviour that makes phishing work — and a coach that behaves like a phisher has
  no business asking for trust;
- puts the secret in a chat transcript, in logs, in whatever the client caches,
  before any "we discard it" promise can apply;
- takes on custody of a credential we have no need for and no good place to store.

`Brand-Language.md` §5 forbids exposing risk to the user for our convenience, and
the Apple/design principle of **responsibility** says cut a feature whose risk
outweighs its value. This one does. So:

1. **Detect** encryption on receipt. A PDF's encryption dictionary is readable
   without the password, so we can tell *that* a file is locked and *which* file,
   without attempting to open it.
2. **Store** the attachment in Supabase Storage; write the `raw_captures` row with
   `status = 'locked'`. Nothing is discarded — the user's data stays theirs, and if
   they later export or we later find a legitimate path, it is all still here.
3. **Say so plainly, and offer the route that works.** In the coach's voice, no
   blame, no credential request:

   > *"That statement's locked, so I can't read it. Two easy ways round it: forward
   > me your transaction alerts instead — those come through fine — or open the
   > statement on your phone and snap the pages."*

4. **Never retry, never ask.** No password field anywhere in the product.

This is a real capability limit, stated honestly rather than engineered around at
the user's expense. The alert path already delivers the core promise, and per §1.5
statements are the *hard* input regardless of encryption.

*(If unlocked statements need first-class support later, the same detect-and-store
step already handles them: an unencrypted PDF simply proceeds to extract.)*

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

### 2.0 STATUS: approved in principle, NOT YET DESIGNED

> **Read this before building any onboarding screen.**
>
> The structure below (2 intro + 3 setup) is **approved**, and the schema it implies
> is safe to write. **The visual design is not done** — it will be designed in Figma
> later, and these screens must be built from that design, not invented from this
> doc.
>
> **What is settled and can be relied on:**
> - Five screens: 2 intro (skippable) + 3 setup (not skippable).
> - What each setup screen *captures* — income shape, one goal, capture activation
>   (§2.3). This is the contract with the backend and it drives the migration.
> - The `profiles` columns and onboarding-state persistence.
> - Onboarding is resumable; a dropped connection must not lose answers.
>
> **What is NOT settled and must come from Figma:**
> - Layout, illustration, and motion on all five screens.
> - Whether the intro is a pager, a scroll, or a single animated sequence.
> - The progress indicator's form (dots, bar, step count, or none).
> - How the income-shape multi-select renders — chips, cards, or a list. The DS has
>   `Chip`, `Checkbox` and `SegmentedControl`; the choice is a design decision, and
>   picking one here would be inventing.
> - The goal-preset treatment.
> - How the alias is presented on screen 3 (§2.4) — a long random string is the one
>   genuinely awkward element in the flow and deserves real design attention.
>
> **When the design lands**, check it against `docs/DS-Component-Completeness.md`
> and build from real DS components, as every other surface in this repo does.
> If a screen needs something the DS lacks, that is a new component with a spec —
> not a one-off in the onboarding folder.
>
> **The illustrations** discussed separately (animated geometric SVG, extending the
> Iconsax language) are intended for the two intro screens. They are the only place
> in the app with room for them, which is also why they should not be built until
> the intro's layout is known.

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
4. **The auth callback currently redirects to `/dashboard`, which is a 404.**
   Decided: there is **no `/dashboard`**. The waitlist site keeps `/`, and the app
   lives under an `(app)` route group — `/home`, `/insights`, `/goals` — matching
   the three tabs `BottomNav` already ships. The callback redirects into the app,
   or to onboarding if `profiles.onboarded_at` is null.

---

## Part 4 — Build order

Sequenced so nothing is built on something that does not exist yet, and so the
first shippable slice does not depend on the heaviest piece.

**Phase A — App shell (blocks everything).**
`(app)` route group with the BottomNav + Composer chrome · PWA manifest · service
worker with a `fetch` handler · auth flow that lands somewhere real · Vercel
Analytics + Speed Insights. Nothing else can be tested without this.

**Phase B — Email capture, alerts only. — SHIPS NOW**
Cloudflare Email Routing → Worker → `/api/ingest/email` · migration `0011` (alias,
`inbox_senders`, `raw_captures` status/`message_id`) · alias generation · sender
allowlist · `email` channel through the existing single-transaction pipeline ·
gating. This is the *whole magic* on the easy input.

**Phase C — Onboarding.**
Profile context columns · 5 screens (2 intro + 3 setup) · goal creation · handoff
to a personalised home. **Design pending** — see the note in §2.0 before building.

**Phase D — Statements.**
Multi-transaction extract · chunking · dedup against existing history · balance
reconciliation · the locked-PDF *decline* path (§1.4) · the batch-review
component. Genuinely the hardest part, and correctly last.

**Why B before D:** an alert forwarded successfully proves the feature in one
action. Statements are where the correctness risk lives — double-counting a user's
spending — and they deserve to be built when the channel around them is already
known-good.

---

## Decisions taken

Recorded so they are not re-litigated:

1. **No password prompt, ever** (§1.4). A statement password derived from DOB or
   account digits is PII and a banking credential; asking for it trains users to
   hand credentials to anything that asks. Locked statements are declined with the
   alert path offered instead.
2. **Email ships in v1**, gated. Alerts first (Phase B), statements later
   (Phase D).
3. **No `/dashboard`.** `(app)` route group, tabs matching `BottomNav`.
4. **Cloudflare Email Routing → Worker**, not Resend inbound — forced by the
   1-domain Resend plan, whose only inbound option demands the apex MX and would
   break `hello@usespry.xyz` (§1.1).

## Still open

1. **Metering vs. blocking email on free** (§1.6). I recommend metering — a free
   user who never feels effortless capture has no reason to pay for more of it.
   Pricing call, one line either way.
2. **Auth method.** Magic link fits an email-centric product and makes the
   `trusted` sender seed trivially correct. Whatever the choice, the callback needs
   building.
3. **A Cloudflare API token** for the Worker deploy (§1.1). Nothing in
   `.env.local` yet.
