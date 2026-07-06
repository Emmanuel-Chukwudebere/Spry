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
