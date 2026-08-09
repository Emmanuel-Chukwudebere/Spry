# Changelog

Everything built for Spry so far, newest first.

This is a **pre-release project** — there is no published version and no git tag
yet, so entries are grouped by date rather than by version number. Once the
waitlist converts into a launched app, the first tagged release becomes `0.1.0`
and these dated groups collapse under it.

Kept in the spirit of [Keep a Changelog](https://keepachangelog.com/en/1.1.0/).
Dates are YYYY-MM-DD. Where a decision is non-obvious, the entry says **why** —
a changelog that only lists what moved is a `git log` with worse formatting.

---

## 2026-08-09

The coming-soon site: shipped, then debugged against production.

### Added

- **Social share card**, generated at `app/opengraph-image.tsx` (1200×630) —
  "Keep more. Grow more." over the tagline, with the real wordmark.
  Generated rather than a static PNG because a PNG cannot be re-fonted, and
  hand-exporting one per copy change is how a share card ends up saying something
  the site no longer says.
- **`app/metadata-copy.ts`** — `TAGLINE`, `PITCH`, `SOCIAL_PITCH`, `PROMISE`,
  imported by both the layout's metadata and the image route, so the `<title>`,
  the `og:description` and the text baked into the image cannot drift apart.
- **`scripts/fetch-og-fonts.mjs`** — downloads Syne 800 and Plus Jakarta Sans
  400/500/700 as TTF into `assets/fonts/` (committed, since the build reads them).
  Satori needs raw font buffers: it cannot use `next/font/google`, cannot read a
  stylesheet, and has no browser font stack. Given nothing it silently falls back
  to a default sans — which is exactly the defect this fixed.
- **`scripts/build-brand-rasters.mjs`** — generates `app/icon.svg` (theme-aware),
  `app/favicon.ico` (16/32/48), `app/apple-icon.png`, and the wordmark PNG the
  confirmation email needs, all from the brand SVGs.
- **Waitlist signup** end to end: `POST /api/waitlist` → Resend audience +
  confirmation email, over the injected-deps seam in `lib/waitlist/`
  (`service.ts` logic · `resend.ts` provider · `http.ts` route logic), with a
  per-IP rate limiter and 33 tests.
- **`WaitlistForm`** with idle → submitting → success/error states. An
  already-subscribed address gets the success state, not an error.

### Fixed

- **Production signup returned 503 on every attempt.** The three Resend env vars
  existed in `.env.local` but were never added to the Vercel project, so
  `waitlistDepsFromEnv()` returned null and the route short-circuited. Confirmed
  in the Vercel runtime logs, then resolved by adding
  `RESEND_API_KEY` / `RESEND_AUDIENCE_ID` / `WAITLIST_FROM` to Production.
  Verified: 18× 200, zero 503.
- **Duplicate confirmation emails.** `makeAddContact` derived `created` from the
  presence of `body.id`. Measured against the live API, Resend's POST is an
  *upsert* that answers `201` with the **same id** whether it created the row or
  matched an existing one:

  ```
  attempt 1: 201 {"object":"contact","id":"4b5ca90b-…"}
  attempt 2: 201 {"object":"contact","id":"4b5ca90b-…"}   ← identical
  ```

  So `created` was always `true` and every repeat signup got a second "you're on
  the list", which reads as though the first one failed. A `GET` on the contact
  now runs first (clean 404 → 200). A failed lookup assumes *existing*: a missed
  confirmation costs far less than mailing someone twice.
- **Dev mocks that faked success.** `lib/waitlist/resend.ts` returned
  `created: true` and swallowed send failures whenever `NODE_ENV` was
  development, and `waitlistDepsFromEnv` fell back to a console-logging stub.
  That hid the exact failure above — a signup reaching nothing at all still
  showed "you're on the list", so addresses vanish and nobody knows. Removed; a
  missing var now logs **which** var and answers an honest 503.
- **The favicon never rendered.** `metadata.icons` paired two SVGs with
  `media: "(prefers-color-scheme: …)"`. No current browser honours `media` on a
  favicon link, so Chrome took the first entry unconditionally — the near-black
  mark — which then vanished against a dark tab strip. Theme awareness now lives
  *inside* `app/icon.svg`.
- **The hero mock overflowed its own frame.** It was a dashboard collage: bar
  labels truncated to "M…", transaction rows collided, and the BottomNav its
  docstring promised was never rendered. A marketing shot showing a broken
  layout argues against the product. Rebuilt as the capture story the headline
  claims — raw bank SMS → sorted transaction → the coach's read with a figure
  attached — still assembled from real DS components so it cannot drift.
- **Headings wrapped twice.** Each carried a hardcoded `<br>` *and* wrapped
  naturally on top of it; measured at 1440px, every accent phrase was 155–281px
  **wider** than its column, so "Keep more. / Then grow more." rendered five
  lines deep with orphaned single words. The two parts are separate blocks now —
  structural, survives any width — with `text-wrap: balance`.
- **Desktop gutters were 144px each side** (`max-w-6xl` in a 1440px viewport),
  which read as a narrow column floating in white. Now `max-w-[90rem]` with
  24/48/64px responsive gutters: content sits 64px from each edge, symmetric.
  No horizontal overflow at 390px.
- **Hero columns** are 1.15fr/0.85fr, not 50/50 — the mock is a fixed 288px
  device, so an even split starved the headline and pushed the form below the
  fold.
- **Header wordmark** 34px → 26px. Its only neighbour is a 14px link.
- **Twitter handle** corrected to `@spryhq`.
- **`app/page.tsx` encoding.** A PowerShell `Set-Content` pass double-encoded
  every non-ASCII character (`₦`, `—`, curly quotes) into cp1252 mojibake.
  Repaired and verified. Use Node, not PowerShell, for bulk edits on files with
  non-ASCII content.

### Changed

- **Landing copy rewritten** against `docs/Brand-Language.md`. The old copy
  described feelings — "a calmer way to see your money" is a mood any finance app
  could claim. Every heading now leads with the **mechanism** (forward an alert,
  snap a receipt, say it out loud) and the **outcome**, quantified, in the
  grow-wealth vocabulary rather than budget-police vocabulary.
- **The audience section names people, not money shapes** — eight groups, with
  traders, market sellers and the self-employed **leading** rather than salary
  earners, because most of the people Spry is for don't collect a salary. Cards
  gained an icon anchor, a three-level hierarchy (person → their problem → the
  mechanism) and equal heights per row; they previously read as a list that had
  been put in boxes.
- **Confirmation email rewritten** in Spry's own first person, as a coach rather
  than a newsletter: the three real capture paths instead of "early access" and
  "zero spam", which every waitlist email claims. Adds a preheader (without one,
  clients scrape the logo's alt text), a plain-text twin, and a says-why footer.
- **SEO metadata** — title under 60 chars so Google shows it whole; `keywords`
  dropped (ignored since 2009, and the old list was stuffing); JSON-LD `offers`
  is now a list so the free tier and the paid tier are both visible, rather than
  a bare `price: "0"` implying the whole product is free.
- **Error copy** is honest about whose fault it is. "The waitlist is not
  available" told the user their address was rejected when in truth the form was
  fine and the deploy was misconfigured.

---

## 2026-08-08

The design system: 58 Figma components ported to React + Tailwind v4.

### Added

- **Token layer** in `app/globals.css` — primitives → Semantic-Light/Dark →
  `@theme inline`, 22 responsive text-style utilities (each carrying its Mobile
  value and stepping up at `md:`/`lg:`, matching the Figma triplets), derived
  tokens, and a motion layer (`--motion-ease-out`, `--duration-press` … ).
  Verified: all 34 semantic colour tokens match Figma exactly.
- **68 components** across every tier — primitives (Button, Input, Checkbox,
  Radio, Toggle, Select, Menu, Tabs, Slider, Stepper, SegmentedControl, Sheet,
  DatePicker, Tooltip…), money composites (AmountText, TxnRow, BalanceHero,
  StatCard, GoalCard, BudgetBar, CategoryChip, PriceTag), debts (DebtRow,
  WhoOwesSummary, RecordPaymentSheet, AddDebtForm), chat/coach (MessageBubble,
  Composer, VoiceButton, Waveform, AttachmentPreview, ProposalCard,
  TypingIndicator), nav/chrome, charts, and states/upsell.
- **Liquid-glass material** (`.glass` / `.glass-raised`), mapped parameter by
  parameter from the Figma `GLASS` effect and documented in
  `docs/Liquid-Glass.md`. Used by BottomNav and Composer, which ship as one
  floating unit.
- **Iconsax layer** (`components/ui/icon.tsx`) — 40 glyphs enumerated from the
  Figma file, `twotone` resting / `bulk` active, with `vector-effect:
  non-scaling-stroke` so twotone strokes survive below 16px.
- **`/ds` proof sheet** — every component in every state, on one page.
- **Extraction scripts** — `dump-tokens.js` (resolves Figma variable *alias
  chains* per mode; the built-in exporter emits `#NaNNaNNaN` and flattens
  Light/Dark), `dump-component-css.js`, `export-logos.js`, `check-icons.js`,
  `icon-drift.cjs`, `visual-check.cjs`.

### Fixed

- **`cn()` silently dropped text colours.** Default `tailwind-merge` read
  `text-label-lg` and `text-on-accent` as the same class group, so the primary
  CTA rendered near-black on blue. Fixed with `extendTailwindMerge` custom class
  groups. Found only by reading computed values back out of the browser.
- **Built from memory instead of the file** — ~15 components were measurably
  wrong until every one was rebuilt from its real `getCSSAsync()` dump.
- **Used lucide instead of Iconsax** across the set.
- **Glass computed to `none`.** Lightning CSS keeps only the *last* of
  `backdrop-filter` / `-webkit-backdrop-filter`, so the standard property written
  first was discarded. `-webkit-` must come **first**.
- **Glass read as a grey slab** — a blur *averages* its backdrop. Added
  `brightness(118%)` and a `::before` specular gradient.
- **Composer height dropped between states** — four separate causes: a 28px
  waveform box against 40px siblings, `items-end` in every state, the multiline
  check latching true (`whitespace-nowrap` inflates `scrollHeight`), and
  `round()` promoting one line to two.
- **Radius never looked round** — a literal rem under half the height leaves flat
  caps. `rounded-full`.
- **The travelling nav pill bled past the bar's edge** on the last tab (`-m-px`
  grew it 1px past its grid cell).
- **CategoryChip vanished inside ProposalCard** — that card's surface is *already*
  `bg-elevated`, so the chip's default fill disappeared into it. Named as
  `tone="tinted"` rather than left for each caller to re-derive.

### Notes

- `text-overflow: ellipsis` does **not** work on a `<textarea>`. There is no CSS
  fix; the placeholder copy was shortened to fit.
- Method that worked: dump the real Figma CSS → build → **measure in the browser
  with Playwright** → fix. A mistyped Tailwind arbitrary value fails silently.

---

## 2026-07-02 → 2026-07-10 · Backend and product foundation

### Added

- **Schema and RLS** — 11 migrations (`supabase/migrations/0000`–`0010`):
  ingestion + intelligence core, function hardening, dedup index, category
  learning RPCs, plans/entitlements, background jobs, auto-enabled RLS, debts.
- **Ingestion pipeline** (R7) composing extract → netting → dedup, over a
  Mistral extraction service with dependency injection (R3) and a versioned,
  Nigeria-context prompt library (R2).
- **Anti-wrapper intelligence** — account registry + self-transfer netting (R4),
  cross-source dedup (R5), and learned categorisation over pgvector (R9), which
  is the moat: the same alert forwarded twice must not count twice.
- **Deterministic money engine** — string-based cents parsing, because float
  rounding on money is not negotiable.
- **APIs** — capture (R8), insights/analytics (R10), tax estimator for the
  Nigeria Tax Act 2025 bands (R11), tool-calling coach chat (R12), background
  cron sweeps (R13), debts and reminders (R15).
- **Billing** — four tiers (Free/Plus/Pro/Premium) with entitlements and
  geo-aware currency (NGN in Nigeria, USD elsewhere).
- **20 test suites**, ~475 tests, all with injected deps — no network, no live
  keys.
- **Docs** — `PRD.md`, `Brand-Language.md`, `Design-Tokens-and-Systems.md`,
  `Design-Brief-All-Phases.md`, `Landing-Page-Brief-Fable.md`,
  `DS-Component-Specs.md`, `DS-Component-Completeness.md`, `MVP-Design-Requirements.md`,
  `Liquid-Glass.md`, `DEPLOY.md`.

### Changed

- **Name locked: Spry** (`usespry.xyz`), after Ledger → Cove → Dabere → TBD.
- **Positioning** moved from expense tracker to **AI money coach** — grow wealth,
  don't police budgets.
- **Pricing de-risked** — freemium with a listener paywall; FX margin dropped;
  tax positioned as a calculator, not advice.
- **Both design briefs made universal-audience** — human message, quiet on
  geography. Nigeria stays the launch market and appears at feature level as
  proof it works, never as a scope limit.
- **Typography expanded** to 22 tokens × 3 breakpoints (66 Figma text styles).

### Security

- Redacted a compromised Mistral test key from `DEPLOY.md`.
- `.gitignore` covers `.vercel` and `.env*.local`.
