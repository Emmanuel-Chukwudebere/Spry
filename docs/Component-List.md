# Spry — Component List (for Figma DS build)
Derived from the app screens (PRD §10.3), the token doc §4, and cross-checked against the SHIPPED backend
(R1–R15 + R-PRICE) so every component maps to a real API shape. **Build all BOUND to variables / text styles —
nothing hardcoded (colours AND text), name every layer, use variants + component properties (incl. instance-swap
for icons from the existing icon library).** See [[spry-figma-ds-component-rules]].

Figma DS so far (2026-07-06): Primitives (44 colour vars incl status ramps) · Semantic-Light (38) ·
Semantic-Dark (38) · 66 text styles (22 tokens × mobile/tablet/desktop) · 44-swatch palette via `variables visualize`.
Icon library: ALREADY IN FILE (Iconsax twotone+bulk) → use as instance-swap targets, do NOT recreate.

**⚠️ Rebuild (2026-07-13):** first component pass was rejected (broken Checkbox + a same-day
palette pivot that was itself reverted) — all components deleted, rebuilding from scratch. The
user pointed to an existing reference design (Wonder file "Spry": Home/Chat/Insights/Goals/
onboarding screens + a literal component-library sheet) and said to use its color direction —
**blue `#2E6BFF` as the one general accent** (Primary buttons, active nav, chart highlight,
selected chip/toggle/checkbox, links) — treating Wonder as inspiration for what's needed, not a
1:1 trace. `var:primary`/`on-primary` (near-black) stays as a SEPARATE token for the Button "Ink"
style, user chat bubbles, avatar circles, and bottom-nav chrome. `bg`/`text`/`border` are back to
the original cool neutral ramp (not warm-tinted). No multicolor category set — category icon
badges are monochrome blue/black/gray per the reference. See `docs/DS-Component-Specs.md` §reverted-pivot.

---

## Tier 1 — Primitives
- **Button** — variants: variant(primary/secondary/ghost/destructive) × size(sm/md/lg) × state(default/loading/disabled); boolean props: fullWidth, hasLeadingIcon, hasTrailingIcon; **instance-swap** leading/trailing icon.
- **IconButton** — size × variant; instance-swap icon (required).
- **Input** — type(text/amount/search) × state(default/focus/error/disabled); slots: label, helper/error text, optional leading/trailing icon (instance-swap). Amount variant uses tabular numerals + currency affix.
- **Textarea** — state variants; char-count slot.
- **Toggle / Switch** — on/off/disabled.
- **Checkbox** — checked/unchecked/indeterminate/disabled.
- **SegmentedControl** — 2–4 segments; used for Debts "Owed to me / I owe" and insight ranges.
- **Slider** — default/disabled.
- **Chip / Pill** — selectable/removable; instance-swap optional icon.
- **Badge** — status(neutral/info/success/warning/error) bound to the 5 status scales (surface/text/border/fill/on-fill). Drives txn tags, debt status, over-budget.
- **Avatar** — image/initials/fallback; sizes.
- **Card** — base surface (elevation/glass variants) — foundation for all Tier-2 composites.
- **Sheet / BottomSheet** — liquid-glass; grabber, header, scroll body, footer actions. Base for RecordPayment, AddDebt, Paywall.
- **Divider**, **Skeleton** (line/block/row presets).

## Tier 2 — Money composites
- **AmountText** — sign(+/−/neutral) × weight × currency; tabular figures; **money direction by sign+weight+icon, NEVER colour** (design-system rule). Props: currency (drives NGN/USD affix), showCaret.
- **TxnRow** — merchant/counterparty, category chip, AmountText, source glyph (SMS/receipt/voice/whatsapp — instance-swap), states: normal / pending-review / self-transfer-muted / duplicate-muted.
- **BalanceHero** — big balance numeral + this-month income/expense deltas (neutral shapes, not red alarms).
- **StatCard**, **InsightCard** (coach insight w/ optional action), **GoalCard** (progress ring + projected date).
- **CategoryChip** — category name + optional icon (instance-swap).
- **BudgetBar** — under / near / over; over uses warning **tint** (still not colour-as-sole-meaning: add icon + label).
- **PriceTag** — tier(free/plus/pro/premium) × currency(NGN/USD) × period(monthly/annual); binds to the 4-tier ladder.

## Tier 2b — Debts / "Who owes me" (NEW — R15)
- **DebtRow** — direction(owed_to_me/i_owe) shown by **icon + label** (instance-swap icon, NOT colour); counterparty; outstanding AmountText; due-date meta; **status badge** open/partial/settled/written_off + an `overdue` emphasis variant (from the reminder logic). Row action: record payment / write off.
- **WhoOwesSummary** — two-column header totals (owed to me vs I owe), per-currency.
- **RecordPaymentSheet** — BottomSheet: amount input (partial/full), "mark settled", "write off" destructive action; shows resulting outstanding.
- **AddDebtForm** — fields: direction (SegmentedControl), counterparty (Input), principal (amount Input), currency, optional due date (date picker), note (Textarea). (Coach `create_debt` tool is the future NL entry path — same underlying create.)

## Tier 3 — Chat / Coach
- **MessageBubble** — role(user/coach); markdown body; optional citation footer.
- **Composer** — text + mic + attach; states (idle/recording/sending).
- **VoiceButton** — idle/recording/processing.
- **AttachmentPreview** — image/audio; remove.
- **ProposalCard** — the AI's proposed transaction(s) awaiting confirm/edit (review-before-save); confirm/edit/reject actions. Also reused for a future debt-from-transfer suggestion.
- **SuggestedPrompt** chips · **TypingIndicator** (blue shimmer).

## Tier 4 — Nav / chrome
- **BottomNav** — floating liquid-glass; Coach tab elevated/centered; instance-swap icons; active/inactive.
- **TopBar** — title + optional back + trailing action(s).
- **NotificationRow / NudgeRow** — one component, variant = kind, covering ALL 6 shipped nudge kinds: `budget_over`, `budget_projection`, `new_subscription`, `monthly_recap`, `debt_due`, `debt_overdue`; states unread/read/dismissed; instance-swap leading icon; **no currency symbol baked into copy** (amounts formatted from data).
- **Toast / ConfirmBanner** — success/info/warning/error (status scales).

## Tier 5 — Charts (bold & simple)
- **BarTrend** (spend over time) · **DonutSpend** (by-category) · **LineProjection** (month-end) · **Sparkline**.
Bind series colours to tokens; keep monochrome + single accent; label directly (avoid legends).

## Tier 6 — States / upsell
- **EmptyState** (per surface: no txns / no debts / no goals) · **ErrorState** · **OfflineBanner**.
- **PaywallSheet** — blurred preview of the gated feature; tier ladder; the `upgrade_required` moment. Variant per feature (tax / fx / leakDetection / projections / export / autoCapture) so the right upgrade point renders (backend returns `feature` + `requiredPlan`).
- **UpgradePrompt** (inline) — the 402/429 in-context nudge; shows currentPlan → requiredPlan.

---

## Backend contract cross-check (what components must render — all live)
- **Money** = integer minor units; the client FORMATS (server never does — AmountText/PriceTag own formatting, pass currency). Nudge/debt copy carries NO currency symbol; amounts live in structured data.
- **Nudge kinds (6):** budget_over, budget_projection, new_subscription, monthly_recap, debt_due, debt_overdue → NotificationRow variants.
- **Debt states:** direction owed_to_me/i_owe; status open/partial/settled/written_off (+ overdue emphasis) → DebtRow.
- **Tiers (4):** free/plus/pro/premium; geo currency NGN (NG) / USD (else) → PriceTag/PaywallSheet.
- **Upgrade payloads:** `{ error:'upgrade_required', feature, currentPlan, requiredPlan }` (402) and `{ error:'rate_limited', requiredPlan }` (429) → PaywallSheet/UpgradePrompt.

## Figma DS build status
DONE in Figma (2026-07-06): 44 primitive colour vars · 38 semantic tokens ×2 (Light+Dark, incl status scales
surface/text/border/fill/on-fill) · 66 text styles (22 × mobile/tablet/desktop) · 44-swatch palette.
TODO: bound swatch+specimen docs frame (rebuild — current docs frame uses hardcoded hex, must bind); component
library tiers 1–6 above.

### Build gotchas (figma-ds-cli Safe Mode)
- Long multi-node `run`/`eval` scripts SILENTLY TRUNCATE — only the tool's OWN batched commands
  (`variables visualize`, `variables create-batch`) and atomic single-node evals persist reliably.
- Daemon `restart` drops the Safe-Mode plugin → user must re-run FigCli in the file. (Connection was down this
  session: stale-token 401 on :3456; restarted daemon, but plugin reconnect is a manual step.)
- Set text `fontName` BEFORE `characters` (Inter default is unloaded → silent fail).
- For the bound docs frame + components: tool's native batch commands OR atomic calls (NOT one big script);
  Yolo mode only if CDP :9222 is open.
- Reference existing icon components by node/key for instance-swap; never redraw icons.
