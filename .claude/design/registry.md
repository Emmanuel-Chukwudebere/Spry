# Component Registry: Spry

Generated from the shipped components — **not hand-authored**.
Regenerate with `node scripts/gen-registry.mjs`.

> **Provenance.** The taste skill prescribes
> `figma-cli extract --sections components`. That call timed out twice at 240s+
> against this file (58 components, deep variant matrices), so this registry is
> generated from the SHIPPED CODE instead — which is the better source here anyway:
> these are the handles `ship` maps onto, the prop unions below ARE the variant
> axes, and the tokens listed are the ones that actually render.
>
> **Cluster detection did NOT run.** `figma-use` is installed, but
> `analyze clusters` depends on the extraction that could not complete.
> Repeated-pattern detection should be treated as **not performed**, not as passed.

**68 components**, every one token-bound. No component carries a literal
colour — verified by grep, where the only hex strings under `components/` are
comments citing Figma values.


## Tier 5 — charts

### `BarTrend`

- **Path:** `components/charts/bar-trend.tsx`
- **Figma:** `BarTrend`
- **Bound tokens:** `text`, `text-muted`

### `DonutSpend`

- **Path:** `components/charts/donut-spend.tsx`
- **Figma:** `DonutSpend`
- **Bound tokens:** `text`, `text-muted`

### `LineProjection`

- **Path:** `components/charts/line-projection.tsx`
- **Figma:** `LineProjection`
- **Bound tokens:** `accent`, `text-faint`, `text-muted`

### `Sparkline`

- **Path:** `components/charts/sparkline.tsx`
- **Figma:** `Sparkline`


## Tier 3 — chat / coach

### `AttachmentPreview`

- **Path:** `components/chat/attachment-preview.tsx`
- **Figma:** `AttachmentPreview`
- **Variant axes:**
  - `placement: tile | pill`
  - `AttachmentType = image | document | audio`
- **Bound tokens:** `bg-elevated`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `CoachAvatar`

- **Path:** `components/chat/coach-avatar.tsx`
- **Variant axes:**
  - `size: sm | md | lg`
- **Bound tokens:** `accent`, `info-surface`

### `Composer`

- **Path:** `components/chat/composer.tsx`
- **Figma:** `Composer`
- **Variant axes:**
  - `ComposerState = idle | typing | recording | sending | disabled`
- **Bound tokens:** `glass material`, `text`, `text-faint`

### `MessageBubble`

- **Path:** `components/chat/message-bubble.tsx`
- **Figma:** `MessageBubble`
- **Variant axes:**
  - `MessageRole = user | coach`
- **Bound tokens:** `bg-elevated`, `ink`, `text`, `text-faint`

### `ProposalCard`

- **Path:** `components/chat/proposal-card.tsx`
- **Figma:** `ProposalCard`
- **Bound tokens:** `bg-elevated`, `text`, `text-muted`

### `SuggestedPrompt`

- **Path:** `components/chat/suggested-prompt.tsx`
- **Figma:** `SuggestedPrompt`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `focus-ring`, `surface-3`, `text`

### `TypingIndicator`

- **Path:** `components/chat/typing-indicator.tsx`
- **Figma:** `TypingIndicator`
- **Bound tokens:** `accent`, `bg-elevated`

### `VoiceButton`

- **Path:** `components/chat/voice-button.tsx`
- **Figma:** `VoiceButton`
- **Variant axes:**
  - `VoiceState = idle | recording | processing`
- **Bound tokens:** `danger-fill`, `danger-on-fill`, `focus-ring`, `glass material`, `text`

### `Waveform`

- **Path:** `components/chat/waveform.tsx`
- **Variant axes:**
  - `variant: recording | playback`
  - `WaveformMode = idle | recording | playing`


## Tier 2b — debts

### `AddDebtForm`

- **Path:** `components/debts/add-debt-form.tsx`
- **Figma:** `AddDebtForm`

### `DebtRow`

- **Path:** `components/debts/debt-row.tsx`
- **Figma:** `DebtRow`
- **Variant axes:**
  - `scale: neutral | info | success | danger`
  - `DebtDirection = owedToMe | iOwe`
  - `DebtStatus = open | partial | settled | overdue`
- **Bound tokens:** `text`, `text-muted`

### `RecordPaymentSheet`

- **Path:** `components/debts/record-payment-sheet.tsx`
- **Figma:** `RecordPaymentSheet`
- **Bound tokens:** `text-muted`

### `WhoOwesSummary`

- **Path:** `components/debts/who-owes-summary.tsx`
- **Figma:** `WhoOwesSummary`
- **Variant axes:**
  - `DebtFilter = owedToMe | iOwe`
- **Bound tokens:** `text-muted`


## Marketing (site only)

### `ProductPreview`

- **Path:** `components/marketing/product-preview.tsx`
- **Bound tokens:** `accent`, `bg`, `bg-elevated`, `glass material`, `info-surface`, `success-text`, `surface-3`, `text`, `text-faint`, `text-muted`

### `WaitlistForm`

- **Path:** `components/marketing/waitlist-form.tsx`
- **Bound tokens:** `danger-text`, `success-border`, `success-fill`, `success-on-fill`, `success-surface`, `text`, `text-muted`


## Tier 2 — money composites

### `AmountText`

- **Path:** `components/money/amount-text.tsx`
- **Figma:** `AmountText`
- **Variant axes:**
  - `size: sm | md | lg`
  - `AmountDirection = in | out | neutral`
- **Bound tokens:** `success-text`, `text`, `text-muted`

### `BalanceHero`

- **Path:** `components/money/balance-hero.tsx`
- **Figma:** `BalanceHero`
- **Variant axes:**
  - `scale: hero | compact`
- **Bound tokens:** `text`, `text-muted`

### `BudgetBar`

- **Path:** `components/money/budget-bar.tsx`
- **Figma:** `BudgetBar`
- **Variant axes:**
  - `BudgetState = under | near | over`
- **Bound tokens:** `accent`, `border`, `danger-fill`, `text`, `text-muted`, `warning-fill`

### `CategoryChip`

- **Path:** `components/money/category-chip.tsx`
- **Figma:** `CategoryChip`
- **Variant axes:**
  - `tone: default | tinted`
  - `CategoryRank = primary | secondary | other`
- **Bound tokens:** `accent`, `bg`, `bg-elevated`, `info-border`, `ink`, `text`, `text-faint`

### `GoalCard`

- **Path:** `components/money/goal-card.tsx`
- **Figma:** `GoalCard`
- **Bound tokens:** `accent`, `bg-elevated`, `border-strong`, `text`, `text-faint`, `text-muted`

### `PriceTag`

- **Path:** `components/money/price-tag.tsx`
- **Figma:** `PriceTag`
- **Variant axes:**
  - `PriceTier = free | plus | pro | premium`
  - `PriceCurrency = NGN | USD`
  - `PricePeriod = monthly | annual`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `text`, `text-faint`, `text-muted`

### `StatCard`

- **Path:** `components/money/stat-card.tsx`
- **Figma:** `StatCard`
- **Also exports:** `InsightCard`
- **Bound tokens:** `accent`, `accent-hover`, `bg-elevated`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `TxnRow`

- **Path:** `components/money/txn-row.tsx`
- **Figma:** `TxnRow`
- **Variant axes:**
  - `TxnState = default | pending | transfer | duplicate`
- **Bound tokens:** `text`, `text-faint`, `text-muted`


## Tier 4 — nav & chrome

### `BottomNav`

- **Path:** `components/nav/bottom-nav.tsx`
- **Figma:** `BottomNav`
- **Variant axes:**
  - `NavTab = home | goals | insights`
- **Bound tokens:** `accent`, `glass material`, `text`

### `NudgeRow`

- **Path:** `components/nav/nudge-row.tsx`
- **Figma:** `NudgeRow`
- **Variant axes:**
  - `NudgeKind = budget_over | budget_projection | new_subscription | monthly_recap | debt_due | debt_overdue`
- **Bound tokens:** `accent`, `bg-elevated`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `TopBar`

- **Path:** `components/nav/top-bar.tsx`
- **Figma:** `TopBar`
- **Bound tokens:** `bg`, `text`, `text-muted`


## Tier 6 — states & upsell

### `EmptyState`

- **Path:** `components/states/empty-state.tsx`
- **Figma:** `EmptyState`
- **Variant axes:**
  - `EmptyContext = noTxns | noDebts | noGoals | noResults`
- **Bound tokens:** `bg-elevated`, `text`, `text-faint`, `text-muted`

### `ErrorState`

- **Path:** `components/states/error-state.tsx`
- **Figma:** `ErrorState`
- **Bound tokens:** `danger-surface`, `danger-text`, `text`, `text-muted`

### `OfflineBanner`

- **Path:** `components/states/offline-banner.tsx`
- **Figma:** `OfflineBanner`
- **Bound tokens:** `warning-border`, `warning-surface`, `warning-text`

### `PaywallSheet`

- **Path:** `components/states/paywall-sheet.tsx`
- **Figma:** `PaywallSheet`
- **Also exports:** `FEATURE_COPY`
- **Variant axes:**
  - `GatedFeature = tax | fx | leakDetection | projections | export | autoCapture`
- **Bound tokens:** `accent`, `text`, `text-muted`

### `UpgradePrompt`

- **Path:** `components/states/upgrade-prompt.tsx`
- **Figma:** `UpgradePrompt`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `text`, `text-muted`


## Tier 1 — primitives

### `Avatar`

- **Path:** `components/ui/avatar.tsx`
- **Figma:** `Avatar`
- **Variant axes:**
  - `size: sm | md | lg`
  - `tone: neutral | ink | accent`
- **Bound tokens:** `accent`, `bg-elevated`, `ink`, `text`

### `Badge`

- **Path:** `components/ui/badge.tsx`
- **Figma:** `Badge`
- **Variant axes:**
  - `scale: neutral | info | success | warning | danger (cva)`
  - `variant: subtle | solid (cva)`
- **Bound tokens:** `bg`, `bg-elevated`, `danger-fill`, `danger-on-fill`, `danger-surface`, `danger-text`, `info-fill`, `info-on-fill`, `info-surface`, `info-text`, `success-fill`, `success-on-fill`, `success-surface`, `success-text`, `text`, `warning-fill`, `warning-on-fill`, `warning-surface`, `warning-text`

### `Button`

- **Path:** `components/ui/button.tsx`
- **Figma:** `Button`
- **Variant axes:**
  - `variant: primary | ink | ghost | quiet | destructive (cva)`
  - `size: sm | md | lg (cva)`
- **Bound tokens:** `accent`, `accent-hover`, `accent-press`, `bg-elevated`, `border`, `border-strong`, `danger-fill`, `danger-on-fill`, `focus-ring`, `ink`, `ink-hover`, `ink-press`, `text`

### `Calendar`

- **Path:** `components/ui/calendar.tsx`
- **Figma:** `Calendar`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `focus-ring`, `surface-3`, `text`, `text-muted`

### `Card`

- **Path:** `components/ui/card.tsx`
- **Figma:** `Card`
- **Also exports:** `CardHeader`, `CardFooter`, `CardTitle`, `CardAction`, `CardDescription`, `CardContent`
- **Variant axes:**
  - `variant: flat | elevated | glass (cva)`
- **Bound tokens:** `bg-elevated`, `glass material`, `surface`, `text`, `text-muted`

### `Checkbox`

- **Path:** `components/ui/checkbox.tsx`
- **Figma:** `Checkbox`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `focus-ring`, `text`

### `Chip`

- **Path:** `components/ui/chip.tsx`
- **Figma:** `Chip`
- **Variant axes:**
  - `variant: assist | filter | input`
  - `selected: true | false (cva)`
  - `interactive: true | false (cva)`
- **Bound tokens:** `accent`, `accent-hover`, `bg-elevated`, `focus-ring`, `surface-3`, `text`

### `DatePickerTrigger`

- **Path:** `components/ui/date-picker-trigger.tsx`
- **Figma:** `DatePicker Trigger`
- **Bound tokens:** `bg-elevated`, `border`, `danger-border`, `danger-text`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `Dialog`

- **Path:** `components/ui/dialog.tsx`
- **Also exports:** `DialogClose`, `DialogContent`, `DialogDescription`, `DialogFooter`, `DialogHeader`, `DialogOverlay`, `DialogPortal`, `DialogTitle`, `DialogTrigger`
- **Bound tokens:** `border`, `text`

### `Divider`

- **Path:** `components/ui/divider.tsx`
- **Figma:** `Divider`
- **Variant axes:**
  - `orientation: horizontal | vertical`
- **Bound tokens:** `border`

### `DropdownMenu`

- **Path:** `components/ui/dropdown-menu.tsx`
- **Also exports:** `DropdownMenuPortal`, `DropdownMenuTrigger`, `DropdownMenuContent`, `DropdownMenuGroup`, `DropdownMenuLabel`, `DropdownMenuItem`, `DropdownMenuCheckboxItem`, `DropdownMenuRadioGroup`, `DropdownMenuRadioItem`, `DropdownMenuSeparator`, `DropdownMenuShortcut`, `DropdownMenuSub`, `DropdownMenuSubTrigger`, `DropdownMenuSubContent`
- **Variant axes:**
  - `variant: default | destructive`
- **Bound tokens:** `accent`, `accent-foreground`, `border`

### `IconButton`

- **Path:** `components/ui/icon-button.tsx`
- **Figma:** `IconButton`
- **Variant axes:**
  - `variant: filled | tonal | ghost (cva)`
  - `tone: accent | ink (cva)`
  - `size: sm | md | lg (cva)`
- **Bound tokens:** `accent`, `accent-hover`, `accent-press`, `bg-elevated`, `focus-ring`, `ink`, `ink-hover`, `ink-press`, `surface-3`, `text`

### `Icon`

- **Path:** `components/ui/icon.tsx`
- **Variant axes:**
  - `IconWeight = twotone | bulk`

### `Input`

- **Path:** `components/ui/input.tsx`
- **Figma:** `Input`
- **Variant axes:**
  - `variant: text | amount | search`
- **Bound tokens:** `bg-elevated`, `border`, `danger-border`, `danger-fill`, `danger-text`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `Label`

- **Path:** `components/ui/label.tsx`

### `Logo`

- **Path:** `components/ui/logo.tsx`
- **Figma:** `Logo`
- **Variant axes:**
  - `variant: wordmark | icon`
  - `tone: light | dark | auto`

### `Menu`

- **Path:** `components/ui/menu.tsx`
- **Figma:** `Menu`
- **Also exports:** `MenuItem`, `ActionMenuItem`, `MenuSeparator`, `ContextMenu`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `danger-surface`, `danger-text`, `focus-ring`, `surface-3`, `text`

### `Radio`

- **Path:** `components/ui/radio.tsx`
- **Figma:** `Radio`
- **Also exports:** `RadioGroup`
- **Variant axes:**
  - `orientation: horizontal | vertical`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `focus-ring`, `text`

### `SegmentedControl`

- **Path:** `components/ui/segmented-control.tsx`
- **Figma:** `SegmentedControl`
- **Bound tokens:** `focus-ring`, `surface`, `surface-3`, `text`, `text-faint`

### `SelectTrigger`

- **Path:** `components/ui/select-trigger.tsx`
- **Figma:** `Select Trigger`
- **Bound tokens:** `bg-elevated`, `border`, `danger-border`, `danger-text`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `SheetShell`

- **Path:** `components/ui/sheet-shell.tsx`
- **Variant axes:**
  - `titleSize: h3 | h4`
- **Bound tokens:** `bg-elevated`, `border-strong`, `focus-ring`, `text`, `text-muted`

### `Sheet`

- **Path:** `components/ui/sheet.tsx`
- **Also exports:** `SheetTrigger`, `SheetClose`, `SheetContent`, `SheetHeader`, `SheetFooter`, `SheetTitle`, `SheetDescription`
- **Variant axes:**
  - `side: top | right | bottom | left`
- **Bound tokens:** `text`

### `Skeleton`

- **Path:** `components/ui/skeleton.tsx`
- **Variant axes:**
  - `shape: line | block | circle | row`
- **Bound tokens:** `bg-elevated`

### `Slider`

- **Path:** `components/ui/slider.tsx`
- **Figma:** `Slider`
- **Bound tokens:** `accent`, `border`, `focus-ring`

### `Toaster`

- **Path:** `components/ui/sonner.tsx`

### `Stepper`

- **Path:** `components/ui/stepper.tsx`
- **Figma:** `Stepper`
- **Bound tokens:** `bg-elevated`, `border-strong`, `focus-ring`, `surface-3`, `text`

### `Tabs`

- **Path:** `components/ui/tab-item.tsx`
- **Figma:** `TabItem`
- **Also exports:** `TabList`, `TabItem`, `TabPanel`
- **Variant axes:**
  - `variant: underline | pill`
- **Bound tokens:** `accent`, `bg-elevated`, `border`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `Table`

- **Path:** `components/ui/table.tsx`
- **Also exports:** `TableHeader`, `TableBody`, `TableFooter`, `TableHead`, `TableRow`, `TableCell`, `TableCaption`

### `Tabs`

- **Path:** `components/ui/tabs.tsx`
- **Also exports:** `TabsList`, `TabsTrigger`, `TabsContent`
- **Variant axes:**
  - `variant: default | line (cva)`

### `Textarea`

- **Path:** `components/ui/textarea.tsx`
- **Figma:** `Textarea`
- **Bound tokens:** `bg-elevated`, `border`, `danger-border`, `danger-fill`, `danger-text`, `focus-ring`, `text`, `text-faint`, `text-muted`

### `Toast`

- **Path:** `components/ui/toast.tsx`
- **Figma:** `Toast`
- **Variant axes:**
  - `ToastScale = neutral | success | warning | danger`
- **Bound tokens:** `bg-elevated`, `border`, `danger-border`, `danger-surface`, `danger-text`, `focus-ring`, `success-border`, `success-surface`, `success-text`, `text`, `warning-border`, `warning-surface`, `warning-text`

### `Toggle`

- **Path:** `components/ui/toggle.tsx`
- **Figma:** `Toggle`
- **Bound tokens:** `accent`, `border`, `focus-ring`, `text`

### `Tooltip`

- **Path:** `components/ui/tooltip.tsx`
- **Figma:** `Tooltip`
- **Also exports:** `TooltipProvider`, `TooltipTrigger`, `TooltipContent`
- **Variant axes:**
  - `side: top | bottom | left | right`
- **Bound tokens:** `bg`, `text`

