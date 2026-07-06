# Spry — Component List (for Figma DS build, deferred)
Researched from the 9 app screens + token-doc §4. Build all BOUND to variables/text styles, nothing hardcoded.
Figma DS so far: Primitives(44 color vars incl status ramps) · Semantic-Light(38) · Semantic-Dark(38) · 11 text styles · docs page.

## Tier 1 — Primitives
Button (primary/secondary/ghost/destructive, sizes, full-width, loading, icon) · IconButton · Input (text/amount) ·
Textarea · Toggle · Checkbox · SegmentedControl · Slider · Chip/Pill · Badge (status scales) · Avatar · Card ·
Sheet/BottomSheet (liquid-glass) · Divider · Skeleton
## Tier 2 — Money composites
AmountText (sign+weight+caret, tabular) · TxnRow · BalanceHero · StatCard · InsightCard · GoalCard · CategoryChip ·
BudgetBar (warning tint on over) · PriceTag (geo NGN/USD)
## Tier 3 — Chat/Coach
MessageBubble (user/coach) · Composer (text+mic+attach) · VoiceButton · AttachmentPreview · ProposalCard ·
SuggestedPrompt chips · TypingIndicator (blue shimmer)
## Tier 4 — Nav/chrome
BottomNav (floating glass, Coach elevated) · TopBar · NotificationRow · Toast/ConfirmBanner
## Tier 5 — Charts (bold & simple)
BarTrend · DonutSpend · LineProjection · Sparkline
## Tier 6 — States/upsell
EmptyState · ErrorState · OfflineBanner · PaywallSheet (blurred preview) · UpgradePrompt (inline)

NOTE: docs page currently uses hardcoded hex — REBUILD bound to variables/styles when resuming (owner: nothing hardcoded even in docs).

## Figma DS build status (2026-07-06)
DONE in Figma: 44 primitive color vars · 38 semantic tokens ×2 (Light+Dark, incl status scales surface/text/border/fill/on-fill) · 66 text styles (22 tokens × mobile/tablet/desktop) · 44-swatch palette via `variables visualize`.
GOTCHA: figma-cli Safe Mode TRUNCATES long multi-node `run`/`eval` scripts — only the tool's OWN batched commands (`variables visualize`) and atomic single-node evals persist reliably. Daemon `restart` drops the Safe-Mode plugin (must re-run FigCli). For the custom bound docs frame + components: use Yolo mode (if 9222 opens) OR the tool's native batch commands OR atomic calls. Set text fontName BEFORE characters (Inter default is unloaded → silent fail).
NEXT (deferred): bound swatch+specimen docs frame; component library (tiers 1-6).
