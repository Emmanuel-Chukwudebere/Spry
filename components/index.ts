/**
 * components/index.ts — the design-system barrel.
 *
 * Every component here is a port of a real Figma component from the Spry
 * "Style Guide" page, grouped by the spec's tiers. Each file names its Figma
 * source and axes in its header comment; see docs/DS-Component-Specs.md for the
 * build contract.
 *
 * House rules, enforced by review rather than by tooling:
 *   • No literal colours. Bind to the semantic token layer (Tailwind aliases in
 *     app/globals.css) — never a hex, never a raw primitive ramp.
 *   • No raw font sizes. Use a text-style utility (`text-h2`, `text-amount`).
 *   • Money direction and status are signalled by sign + weight + icon + label.
 *     Colour reinforces; it never carries the meaning alone.
 */

// ── Tier 1 — primitives ─────────────────────────────────────────────────────
export { Avatar } from "./ui/avatar"
export { Badge, badgeVariants } from "./ui/badge"
export { Button, buttonVariants } from "./ui/button"
export {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
  cardVariants,
} from "./ui/card"
export { Checkbox } from "./ui/checkbox"
export { Chip, chipVariants } from "./ui/chip"
export { Divider } from "./ui/divider"
export { IconButton, iconButtonVariants } from "./ui/icon-button"
export { Calendar } from "./ui/calendar"
export { DatePickerTrigger } from "./ui/date-picker-trigger"
export { Icon, ICONS, type IconName, type IconWeight } from "./ui/icon"
export { Input } from "./ui/input"
export { Logo } from "./ui/logo"
export { SheetShell } from "./ui/sheet-shell"
export {
  ActionMenuItem,
  ContextMenu,
  Menu,
  MenuItem,
  MenuSeparator,
} from "./ui/menu"
export { SelectTrigger } from "./ui/select-trigger"
export { Radio, RadioGroup } from "./ui/radio"
export { SegmentedControl } from "./ui/segmented-control"
export { Skeleton } from "./ui/skeleton"
export { Slider } from "./ui/slider"
export { Stepper } from "./ui/stepper"
export { TabItem, TabList, TabPanel, Tabs } from "./ui/tab-item"
export { Textarea } from "./ui/textarea"
export { Toast } from "./ui/toast"
export { Toggle } from "./ui/toggle"
export {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip"

// ── Tier 2 — money composites ───────────────────────────────────────────────
export { AmountText } from "./money/amount-text"
export { BalanceHero } from "./money/balance-hero"
export { BudgetBar } from "./money/budget-bar"
export { CategoryChip } from "./money/category-chip"
export { CategoryFigure } from "./money/category-figure"
export { GoalCard } from "./money/goal-card"
export { MoneyFigure, formatKobo } from "./money/money-figure"
export { PriceTag, formatMinor } from "./money/price-tag"
export { InsightCard, StatCard } from "./money/stat-card"
export { TxnRow } from "./money/txn-row"

// ── Tier 2b — debts ─────────────────────────────────────────────────────────
export { AddDebtForm } from "./debts/add-debt-form"
export { DebtRow } from "./debts/debt-row"
export { RecordPaymentSheet } from "./debts/record-payment-sheet"
export { WhoOwesSummary } from "./debts/who-owes-summary"

// ── Tier 3 — chat / coach ───────────────────────────────────────────────────
export { AttachmentPreview } from "./chat/attachment-preview"
export { CoachAvatar } from "./chat/coach-avatar"
export { Composer } from "./chat/composer"
export { Waveform } from "./chat/waveform"
export { MessageBubble } from "./chat/message-bubble"
export { ProposalCard } from "./chat/proposal-card"
export { SuggestedPrompt } from "./chat/suggested-prompt"
export { TypingIndicator } from "./chat/typing-indicator"
export { VoiceButton } from "./chat/voice-button"

// ── Tier 4 — nav / chrome ───────────────────────────────────────────────────
export { BottomNav } from "./nav/bottom-nav"
export { NudgeRow } from "./nav/nudge-row"
export { TopBar } from "./nav/top-bar"

// ── Tier 5 — charts ─────────────────────────────────────────────────────────
export { BarTrend } from "./charts/bar-trend"
export { DonutSpend } from "./charts/donut-spend"
export { LineProjection } from "./charts/line-projection"
export { Sparkline } from "./charts/sparkline"

// ── Tier 6 — states / upsell ────────────────────────────────────────────────
export { EmptyState } from "./states/empty-state"
export { ErrorState } from "./states/error-state"
export { OfflineBanner } from "./states/offline-banner"
export { PaywallSheet, type GatedFeature } from "./states/paywall-sheet"
export { UpgradePrompt } from "./states/upgrade-prompt"

// ── Types ───────────────────────────────────────────────────────────────────
export type { AmountDirection } from "./money/amount-text"
export type { CategoryRank } from "./money/category-chip"
export type { TxnState } from "./money/txn-row"
export type { BudgetState } from "./money/budget-bar"
export type { PriceCurrency, PricePeriod, PriceTier } from "./money/price-tag"
export type { DebtDirection, DebtStatus } from "./debts/debt-row"
export type { ComposerState } from "./chat/composer"
export type { MessageRole } from "./chat/message-bubble"
export type { VoiceState } from "./chat/voice-button"
export type { NavTab } from "./nav/bottom-nav"
export type { NudgeKind } from "./nav/nudge-row"
export type { EmptyContext } from "./states/empty-state"
export type { ToastScale } from "./ui/toast"
