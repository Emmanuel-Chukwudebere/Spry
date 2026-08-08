# Spry DS — Per-Component Specs + Documentation Contract

The build contract for every component: exact **variant axes**, **properties**
(boolean/instance-swap/text), **states**, **token/text-style bindings**, and the
**documentation** each component carries. Build to THIS; a component ships only
when it matches its spec here AND passes the §2 checklist in
[[DS-Component-Completeness]]. Tokens/icons confirmed live (see §Vocabulary below).

Conventions used in every spec:
- **Fill/stroke** = a semantic variable, never hex. **Text** = a text
  style (`Mobile/Body/Large`), never raw size. Every **layer named**. Money by
  **sign+weight+icon, never color alone**.
- Icons = **INSTANCE_SWAP** of the Vuesax library, never redrawn.
- Radius: pill=`999`, card=16, input/button=12 (no radius tokens exist → px).

## ⚠️ Reverted pivot (2026-07-13) — back to blue `#2E6BFF` as the general accent
A same-day pivot briefly moved to a warm-cream palette with teal reserved as an
"AI-coach-only" signal (see the now-superseded `spry-design-pivot-2026-07` memory). The
user then pointed to an existing, fully-designed reference file (Wonder, file "Spry" —
dozens of screens: Home, Chat, Insights, Goals, onboarding, a literal "Spry Component
Library Sheet") and said explicitly: **revert to the blue.** That reference is now the
single source of truth for color, and it uses blue `#2E6BFF` as the ONE general accent
across every screen (buttons, active nav, chart bars, focus states, links) — not
scoped to any one feature. Tokens (confirmed matching the reference exactly):
- `bg`/`bg-elevated`/`surface*` → cool white/light-gray (Light: `#FFFFFF`/`#F7F7F8`) /
  near-black (Dark) — back to the ORIGINAL neutral ramp, not warm-tinted.
- `accent`/`accent-hover`/`accent-press`/`on-accent`/`focus-ring` → `blue/500 #2E6BFF`
  (+600/700 shades). General-purpose — buttons, active states, chart fills, links,
  chip fills, progress fills. No longer coach-scoped.
- `primary`/`primary-hover`/`primary-press`/`on-primary` → near-black (`neutral/950`
  Light, `neutral/white` Dark) — kept as a SEPARATE token (not removed), because the
  reference's Button has a second high-contrast style: **Ink** (solid near-black),
  distinct from **Primary** (solid blue). Both are real, named Style variants — see
  the corrected Button spec below.
- Removed: the `category/*` multicolor set and `warm/*` primitives added during the
  pivot — the reference shows category icon-badges as plain blue/black/gray circles,
  not a multicolor set, so that addition is deleted rather than reused.
- Status scales (`success/warning/danger/info` × `/surface /text /border /fill /on-fill`)
  unchanged throughout — never touched by either pivot.
- Typography unchanged: `Syne` (bold headlines) / `Plus Jakarta Sans`+`Inter` body — matches
  the reference's `font-['Syne']`/`font-['Inter']` usage exactly.
- **FinancialHealthBar is DROPPED** — it was speculative (inspired by an unrelated
  screenshot), and the real reference has no such component; do not build it.

---

## ✅ Icon library: FULL Vuesax set present (no blocker — corrected 2026-07-10)
The file contains the COMPLETE Vuesax library (~6005 components total): **linear 1019,
bold 997, outline 993, twotone 977, bulk 997, broken 997** — ≈875–893 UNIQUE glyphs per weight.
(An earlier "only 10 icons" note was WRONG — `find` was truncating; counted properly via
`figma.root.findAllWithCriteria({types:['COMPONENT']})`.)
**Brand default weight = `twotone`** (per brand doc: twotone + bulk derive their 2nd tone
from OPACITY, so they stay monochrome and invert in dark mode). Use `vuesax/twotone/<name>`
as the instance-swap default; `bulk` for emphasis/active states.
Confirmed present in twotone (the glyphs these specs reference): home/home-2, chart-2/graph,
message/messages/message-text, send/send-2, microphone(-2), camera, add/add-circle,
close-circle/close-square, arrow-up/-down/-left/-right, search-normal, notification(-bing),
setting(-2), profile(-circle)/user, trash, edit(-2), tick-circle/tick-square, info-circle,
warning-2, calendar, filter, more/more-circle, eye/eye-slash, **magicpen** (AI/coach sparkle),
star, flag (goals), wallet(-add), paperclip/attach-circle, category, money, dollar-circle, card.
**Money direction** (AmountText/DebtRow) → semantic pairs: `money-recive`/`money-send` or
`receive-square`/`send-square` or `arrow-circle-down`/`import`+`export`. So direction is
icon+label (never color) with a REAL glyph. Nothing to import — every NEED-ICON note below is resolved.

---

# TIER 1 — Primitives

## Button  *(reference standard, matches the Wonder "Spry Component Library Sheet")*
- **Variant axes:** `Style` = Primary | Ink | Ghost | Quiet | Destructive · `Size` = SM | MD | LG · `State` = Default | Hover | Pressed | Disabled.
- **Properties:** `label` TEXT (default "Button") · `leadingIcon` INSTANCE_SWAP (default wallet-add) · `trailingIcon` INSTANCE_SWAP · `hasLeadingIcon` BOOLEAN (default false) · `hasTrailingIcon` BOOLEAN (default false).
- **Bindings:** Primary bg `var:accent`, label `var:on-accent` (the blue CTA — "one per view"); Ink bg `var:primary`, label `var:on-primary` (solid near-black, secondary-strong emphasis); Ghost transparent + stroke `var:border`, label `var:text`; Quiet bg `var:bg-elevated`, label `var:text` (no stroke); Destructive bg `var:danger/fill`, label `var:danger/on-fill`. Hover/Pressed darken the active fill one step (`accent-hover/-press` or `primary-hover/-press`); Disabled→50% opacity + no interaction, label `var:text-faint`. Label text style `Mobile/Body/Large` (SM=Body/Small, LG=Heading/H4) — bound to the STYLE, never a raw size. Shape pill `999`.
- **Sizes:** SM py8 px16 icon16 · MD py12 px24 icon18 · LG py16 px28 icon20.
- **Docs card:** anatomy (container/leading icon/label/trailing icon), all Style×Size×State in a grid, do/don't (don't use color alone to signal destructive — pair with the label/icon; Primary is the ONE blue CTA per screen — reach for Ink/Quiet/Ghost for everything else), usage ("primary = one per view").

## IconButton
- **Axes:** `Style` = Filled | Tonal | Ghost · `Size` = SM | MD | LG · `State` = Default | Hover | Pressed | Disabled.
- **Props:** `icon` INSTANCE_SWAP (required, default wallet-add).
- **Bindings:** Filled `var:accent`/`var:on-accent` (or `var:primary`/`var:on-primary` for the near-black avatar/settings-button pattern seen in the reference — Filled covers both via the same icon-only shape, colored per usage); Tonal `var:bg-elevated`/`var:text`; Ghost transparent/`var:text`. Square, radius pill or 12. Icon-only (a11y: needs a name).
- **Docs:** anatomy, sizes, "use when the icon is unambiguous; else use Button".

## Input  (icons: twotone/search-normal, twotone/eye + eye-slash)
- **Axes:** `Type` = Text | Amount | Search · `State` = Default | Focus | Filled | Error | Disabled.
- **Props:** `label` TEXT · `placeholder` TEXT · `value` TEXT · `helperText` TEXT · `hasLeadingIcon` BOOL · `leadingIcon` INSTANCE_SWAP · `hasTrailingIcon` BOOL · `trailingIcon` INSTANCE_SWAP.
- **Bindings:** container bg `var:bg-elevated`, stroke `var:border` (Focus→`var:focus-ring`, Error→`var:danger/border`), text `var:text`, placeholder `var:text-faint`, helper `var:text-muted` (Error→`var:danger/text`). Amount type: tabular numerals + currency affix (`var:text-muted`). Text style `Mobile/Body/Large`. Radius 12.
- **Docs:** anatomy (label/field/leading/value/trailing/helper), all states, error pattern, amount variant note (integer minor units, client formats).

## Textarea — like Input Text, multi-line, `charCount` TEXT prop, min-height, `State` Default|Focus|Error|Disabled.
## Toggle/Switch — `State` = On | Off | Disabled; track `var:accent` (on) / `var:border` (off); thumb `var:neutral/white`. Docs: on/off/disabled.
## Checkbox — `State` = Unchecked | Checked | Indeterminate | Disabled; checked fill `var:accent`, tick `var:on-accent`; box stroke `var:border`. Box is a REAL 20×20 frame (not defaulted/auto-sized), tick is a REAL `twotone/tick-square` instance nested + sized to fit — never the `<Icon>` JSX placeholder. `label` TEXT (optional trailing label).
## Radio / RadioGroup — Radio: `State` = Unselected | Selected | Disabled; ring stroke `var:border`, selected dot + ring `var:accent`. `label` TEXT. RadioGroup = a layout of Radios, single-select, `orientation` H|V. Docs: radio vs checkbox (single vs multi), vs SegmentedControl (few inline options).
## Select / Dropdown (icons: twotone/arrow-down, tick-circle) — the trigger + menu pair. **Trigger** `State` = Default | Focus | Open | Filled | Error | Disabled; looks like Input with a trailing chevron; `label`/`placeholder`/`value` TEXT. **MenuItem** `State` = Default | Hover | Selected | Disabled; `label` TEXT + optional leading `icon` INSTANCE_SWAP + trailing check when Selected. Menu = a `var:bg-elevated` surface (radius 12, hairline `var:border`) hosting MenuItems. Docs: single vs multi-select, trigger states, keyboard note.
## Menu / ContextMenu (icon: twotone/more) — floating action list (not a form field): MenuItem rows (label + optional icon + optional trailing shortcut/badge), `destructive` BOOL row variant (`var:danger/text`), Divider between groups. Trigger via IconButton(more). Docs: action menu vs Select.
## DatePicker (icons: twotone/calendar, arrow-left/right) — trigger (Input-like, calendar icon) + calendar popover (month grid, selected day `var:accent`/`var:on-accent`, today ring `var:focus-ring`, range highlight `var:accent/surface`). `State` Default|Focus|Open|Disabled. Used by AddDebtForm due-date, tax year. Docs: single + range.
## Tooltip — `Placement` Top|Bottom|Left|Right; `text` TEXT; bg `var:text` / label `var:bg` (inverse), small radius, caret. Docs: hover/focus, keep terse.
## Tabs — `Variant` = Underline | Pill; TabItem `State` Default|Active|Disabled (Active label `var:text` + `var:accent` indicator, inactive `var:text-muted`); `label` TEXT + optional `count` badge. Distinct from BottomNav (in-page vs app nav) and SegmentedControl (2–4 exclusive filter). Docs: when tabs vs segmented.
## Stepper / QuantityInput — `−` / value / `+` (IconButtons + tabular value); `State` Default|Min|Max|Disabled. Docs: bounded numeric input.
## SegmentedControl — `segments` = 2 | 3 | 4; selected seg bg `var:bg-elevated` + `var:text`, unselected `var:text-muted`; track `var:bg`. Used for Debts owed-to-me/I-owe. Docs: 2–4 segments, single-select; vs Tabs (nav) & Radio (list).
## Slider — `State` Default|Disabled; track `var:border`, fill `var:accent`, thumb white. 
## Chip/Pill — `Style` = Assist | Filter(selected/unselected) | Input(removable) · `State`; `label` TEXT, `hasIcon` BOOL, `icon` INSTANCE_SWAP, `removable` BOOL (icon twotone/close-circle). Bind selected `var:accent`/`var:on-accent`, else `var:bg-elevated`/`var:text` — matches the reference's blue-filled selected chip ("Food" in the alert-parsing screen) with a white check icon.
## Badge — `Scale` = Neutral | Info | Success | Warning | Danger · `Variant` = Subtle | Solid. Props: `text` TEXT, `hasIcon` BOOL (default false), `icon` INSTANCE_SWAP (leading, 14px; e.g. tick-square on Settled, warning-2 on Overdue), `hasDot` BOOL (small status dot alt to icon). Subtle→`{scale}/surface` bg + `{scale}/text` (icon inherits `{scale}/text`); Solid→`{scale}/fill` bg + `{scale}/on-fill`. Text = `Mobile/Label/Small`. THE status primitive (debt/txn/budget). Docs: all 5 scales × 2 variants, with/without icon; "never the only signal (pair color with icon+label)."
## Avatar — `Type` = Image | Initials | Icon · `Size` SM|MD|LG; fallback bg `var:bg-elevated`, initials `var:text`. Fallback icon `twotone/profile`.
## Card — `Variant` = Flat | Elevated | Glass · slots via `<Slot>`; bg `var:bg-elevated`, stroke `var:border`, radius 16. Glass = Apple liquid-glass (glassDepth high, glassRadius low). Base for all Tier-2 composites. Docs: variants, elevation, when-glass.
## Sheet/BottomSheet — `Type` = Sheet | Modal; grabber, header (title + close-circle), body Slot, footer actions; liquid-glass surface `var:bg-elevated`. Base for RecordPayment/AddDebt/Paywall.
## Divider — `Orientation` H|V; stroke `var:border`. · ## Skeleton — `Shape` Line|Block|Circle|Row; fill `var:bg-elevated` shimmer.

# TIER 2 — Money composites

## AmountText  *(the money-rule component)*
- **Axes:** `Direction` = In | Out | Neutral · `Size` = SM | MD | LG(hero).
- **Props:** `amount` TEXT (formatted by client) · `currency` TEXT · `showSign` BOOL · `showIcon` BOOL · `directionIcon` INSTANCE_SWAP (twotone/money-recive for In, money-send for Out).
- **RULE:** direction = sign (`+`/`−`) + weight (In=semibold) + icon (up/down). **Color is NOT the signal** (text stays `var:text`; at most a subtle `var:success/text` accent, never the sole cue). Tabular numerals. Sizes map to Display/Heading/Body text styles.
- **Docs:** the money-direction rule stated explicitly, In/Out/Neutral × sizes, "why not red/green" (accessibility + brand), currency-affix placement.

## TxnRow — `State` = Default | Pending | Transfer(muted) | Duplicate(muted). Props: `merchant` TEXT, `category` TEXT, `date` TEXT, embeds **AmountText** + **CategoryChip** + source glyph INSTANCE_SWAP (twotone/message-text=sms, receipt-item=receipt, microphone=voice), `showCategory` BOOL. Pending→Badge(Warning); transfer/dup→`var:text-faint` + de-emphasized. Docs: anatomy, all states, "self-transfers/dupes never double-count."
## BalanceHero — big balance (AmountText LG/hero, `Display/2XL`), label `var:text-muted`, this-month in/out deltas. `balance`/`income`/`expense` TEXT. Docs: home hero, neutral not alarmist.
## StatCard / InsightCard — Card + `title`/`value`/`caption` TEXT; InsightCard adds coach line + optional action Button + `twotone/magicpen` (AI sparkle). Docs: stat vs insight.
## GoalCard — progress ring/bar + `name`/`saved`/`target`/`projectedDate` TEXT; fill `var:accent`, track `var:border-strong` or `var:bg`. Matches the reference's blue progress bar on a light-gray card + a check-icon nudge line below. Docs: progress, projected-date.
## CategoryChip — Chip bound to a category; `name` TEXT + `icon` INSTANCE_SWAP. Icon-badge circle bg is monochrome per the reference (`var:accent` for the top/primary category, `var:primary` or `var:text-faint` for the rest, cycling through those three) — NOT a multicolor set.
## BudgetBar — `State` = Under | Near | Over; track `var:border`, fill `var:accent` (Near→`var:warning/fill`, Over→`var:danger/fill`) + Badge + label (not color-only). `spent`/`limit` TEXT. Docs: 3 states, "tint + label, never tint alone."
## PriceTag — `Tier` = Free|Plus|Pro|Premium · `Currency` = NGN|USD · `Period` = Monthly|Annual. `price`/`period` TEXT. Binds to the geo ladder (NGN kobo / USD cents). Docs: geo note, annual=10×monthly.

# TIER 2b — Debts (R15)

## DebtRow
- **Axes:** `Direction` = OwedToMe | IOwe · `Status` = Open | Partial | Settled | Overdue.
- **Props:** `counterparty` TEXT · `dueDate` TEXT · embeds **AmountText** (outstanding) + **Badge** (status) · `directionIcon` INSTANCE_SWAP (twotone/receive-square "owed to me" / send-square "I owe").
- **RULE:** direction by **icon + label**, NOT color. Overdue→Badge(Danger). Status→Badge scale (Open=Neutral, Partial=Info, Settled=Success, Overdue=Danger).
- **Docs:** both directions × 4 statuses, "who owes me" framing, direction-not-by-color.

## WhoOwesSummary — two totals (owed to me / I owe) per currency, each an AmountText; SegmentedControl header. 
## RecordPaymentSheet — BottomSheet: amount Input, "mark settled" + "write off"(destructive Button); shows resulting outstanding (AmountText). Props: `outstanding` TEXT.
## AddDebtForm — SegmentedControl(direction) + Input(counterparty) + Amount Input(principal) + currency + date + Textarea(note) + submit Button.

# TIER 3 — Chat/Coach  (icons: twotone/microphone, camera, send-2, paperclip, magicpen)
## MessageBubble — `Role` = User | Coach; User bg `var:primary`/`var:on-primary` (near-black, matches the reference's dark user-message bubble), Coach `var:bg-elevated`/`var:text`; markdown body; `hasCitation` BOOL. Coach avatar (separate Avatar instance next to the bubble, not the bubble itself) is `var:accent` blue with the `magicpen` sparkle icon, per the reference's Chat screen and Insight card.
## Composer / ChatInput  *(the chat input bar — primary coach-capture surface)* (icons: twotone/microphone, paperclip/camera, send-2)
- **Anatomy (named layers):** Container (pill/rounded, `var:bg-elevated` + hairline `var:border`, liquid-glass optional) › Attach IconButton (Ghost, camera/paperclip) › Textarea (auto-grow 1→N lines, `placeholder` `var:text-faint`, value `var:text`, `Mobile/Body/Large`) › VoiceButton (mic) › Send IconButton (Filled `var:accent`).
- **Variant axis:** `State` = Idle | Focus | Typing | Recording | Sending | Disabled. Idle→mic shown, send hidden/disabled; Typing→send enabled (`var:accent`), mic optional; Recording→VoiceButton pulses `var:danger/fill` + waveform, other controls dim; Sending→send shows spinner; Disabled→whole bar `var:text-faint`.
- **Props:** `placeholder` TEXT (e.g. "Ask your coach or log an expense…") · `value` TEXT · `hasAttach` BOOL · `hasVoice` BOOL · `attachIcon`/`voiceIcon`/`sendIcon` INSTANCE_SWAP.
- **Behavior notes:** multiline auto-grow with a max height then scroll; safe-area / keyboard-avoiding on PWA; this is ALSO the quick-capture surface (text/voice/photo → the ingest pipeline), so it pairs with ProposalCard for review-before-save.
- **Docs:** anatomy, all 6 states (esp. Idle vs Typing vs Recording), do/don't ("don't hide send until there's input; don't block the bar while sending — show the spinner in place").
## VoiceButton — `State` = Idle | Recording | Processing; mic icon INSTANCE_SWAP; recording→`var:danger/fill` pulse.
## AttachmentPreview — `Type` Image|Audio; thumbnail + remove(close). 
## ProposalCard — Card: the AI's proposed txn awaiting confirm/edit/reject (review-before-save); embeds TxnRow-like fields + Confirm/Edit/Reject Buttons. Reused for debt-from-transfer suggestion.
## SuggestedPrompt — Chip(Assist) with sparkle icon. · ## TypingIndicator — 3-dot blue shimmer (`var:accent`).

# TIER 4 — Nav/chrome  (tab icons: twotone/home-2, chart-2, message-text, magicpen [Coach], profile)
## BottomNav — solid bg `var:primary` (near-black chrome, matches the reference exactly — flat, not glass); `tabs` = 4. Tab icons INSTANCE_SWAP + `active`/`inactive` state: active→`var:accent` blue fill/ring (the reference shows the active tab both filled blue AND ring-outlined blue), inactive→`var:on-primary` at reduced opacity. Docs: active vs inactive, all 4 tabs (Home/Coach/Goals/Insights per the reference's icon set: home-2, magicpen, flag or target, chart-pie).
## TopBar — `title` TEXT + optional back(chevron) + trailing IconButton(s); bg `var:bg`.
## NotificationRow / NudgeRow — **`Kind` = budget_over | budget_projection | new_subscription | monthly_recap | debt_due | debt_overdue** (the 6 shipped nudge kinds) · `State` = Unread | Read | Dismissed. Props: `title`/`body` TEXT, `icon` INSTANCE_SWAP per kind, `timestamp` TEXT. Unread→`var:accent` dot. **NO currency symbol in copy** (from data). Docs: all 6 kinds, unread/read.
## Toast/ConfirmBanner — `Scale` Neutral|Success|Warning|Danger; bound to status scales; auto-dismiss.

# TIER 5 — Charts (bold, simple, blue + black + gray)
## BarTrend (spend/time) · DonutSpend (by-category) · LineProjection (month-end) · Sparkline.
Matches the reference's Insights screen exactly: bars/lines use `var:accent` blue for the CURRENT/highlighted
period or top category, `var:primary` (near-black) for the second-ranked series, `var:text-faint` gray for the
rest — a 3-tone system (blue/black/gray), not a multicolor palette. Label directly (no legends). Docs: the
3-tone ranking rule, direct labels always.

# TIER 6 — States/upsell
## EmptyState — `Context` = NoTxns | NoDebts | NoGoals | NoResults; illustration/icon + `title`/`body` TEXT + optional Button.
## ErrorState · OfflineBanner — status-scale bound.
## PaywallSheet — `Feature` = tax | fx | leakDetection | projections | export | autoCapture (matches backend `feature`); blurred preview + PriceTag ladder + upgrade Button; binds to `{ upgrade_required, feature, currentPlan, requiredPlan }`. Docs: one variant per gated feature.
## UpgradePrompt (inline) — the 402/429 in-context nudge; `currentPlan`→`requiredPlan` TEXT.

---

## Documentation each component carries (the doc contract)
Every component ships WITH documentation, built in-canvas + bound (never hardcoded):
1. **Anatomy** — the component with its named parts labeled (container, icon, label…).
2. **Variants grid** — all Style×Size×State (or the set) laid out with row/col labels (`combos` does this).
3. **Props table** — name · type (variant/bool/instance-swap/text) · default · description.
4. **Bindings note** — which tokens/text styles it uses (proves nothing hardcoded).
5. **Do / Don't** — 2–3 each; ALWAYS include the money-rule don't where relevant
   ("don't signal direction/status by color alone").
6. **Usage** — one line on when to reach for it.
A **DS Documentation page** (rebuilt bound to variables — the old hardcoded-hex docs
frame is replaced) hosts these, grouped by tier. `extract` → DESIGN.md keeps the
spec and the file in roundtrip sync; `spec <name> --check <id>` enforces axes/height.

## Vocabulary (confirmed live, matches the Wonder reference exactly as of 2026-07-13)
Colors: `accent/-hover/-press`, `on-accent` (blue `#2E6BFF` — the ONE general accent: Primary
buttons, active nav, chart highlight, chip/toggle/checkbox selected state, links, focus-ring —
NOT scoped to any single feature); `primary/-hover/-press`, `on-primary` (near-black — Ink
button, user chat bubbles, avatar/settings circles, bottom-nav chrome bg); `bg`, `bg-elevated`
(cool white/light-gray Light, near-black Dark — the ORIGINAL neutral ramp), `text`, `text-muted`,
`text-faint`, `border`, `border-strong`; status `success|warning|danger|info` ×
`/surface /text /border /fill /on-fill` (unchanged throughout). Primitives: neutral/blue/green/
amber/red ramps (no `warm/*`/`teal/*`/`category/*` — those were added then removed same-day).
Text styles (66): `{Mobile|Tablet|Desktop}/{Display/2XL..L, Heading/H1..H4, Body/*, Title,
Caption, Overline, Link}` — `Syne` bold display / `Plus Jakarta Sans`+`Inter` body, matching
the reference's `font-['Syne']`/`font-['Inter']` classes. Icons: FULL Vuesax library (~6005
comps; ~875 unique glyphs ×6 weights) — default weight **twotone** (monochrome via opacity),
`bulk` for active/emphasis. No import needed. Wonder is a REFERENCE for direction (palette,
button vocabulary, icon-circle patterns) — build with judgment, not a 1:1 trace.

## Build order (value-first; each ships complete + documented)
Button → Checkbox (fixed: real 20×20 box + real tick instance) → Badge → AmountText → Input →
Card → TxnRow → BalanceHero → DebtRow → BottomNav → NotificationRow →
PaywallSheet → Sheet → then Chat/Coach / Charts / States.
(No icon import needed — full Vuesax twotone/bulk set is already in-file.)
