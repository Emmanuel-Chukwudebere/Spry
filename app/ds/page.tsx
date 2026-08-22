/**
 * app/ds/page.tsx — the design-system proof sheet.
 *
 * A dev-only surface that renders the components which can only be judged in
 * motion or in context: the liquid-glass chrome over real scrolling content, the
 * recording and playback waveforms, the coach's typing rhythm, and the menu
 * surfaces. Static Figma frames can't show any of these, and neither can a
 * screenshot of a component in isolation.
 *
 * The glass section deliberately places the bar over dense, colourful content —
 * a translucent material looks fine over a blank page and falls apart over text,
 * which is exactly the case worth checking.
 *
 * Not linked from the app. `/ds` in dev.
 */
"use client"

import * as React from "react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Card } from "@/components/ui/card"
import { Checkbox } from "@/components/ui/checkbox"
import { Chip } from "@/components/ui/chip"
import { Icon } from "@/components/ui/icon"
import { Input } from "@/components/ui/input"
import { Menu, MenuItem, ActionMenuItem, MenuSeparator } from "@/components/ui/menu"
import { Radio, RadioGroup } from "@/components/ui/radio"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { SelectTrigger } from "@/components/ui/select-trigger"
import { Slider } from "@/components/ui/slider"
import { Stepper } from "@/components/ui/stepper"
import { Toast } from "@/components/ui/toast"
import { Toggle } from "@/components/ui/toggle"
import { AmountText } from "@/components/money/amount-text"
import { BudgetBar } from "@/components/money/budget-bar"
import { CategoryChip } from "@/components/money/category-chip"
import { GoalCard } from "@/components/money/goal-card"
import { InsightCard, StatCard } from "@/components/money/stat-card"
import { TxnRow } from "@/components/money/txn-row"
import { DebtRow } from "@/components/debts/debt-row"
import { Calendar } from "@/components/ui/calendar"
import { DatePickerTrigger } from "@/components/ui/date-picker-trigger"
import { AttachmentPreview } from "@/components/chat/attachment-preview"
import { Composer } from "@/components/chat/composer"
import { ProposalCard } from "@/components/chat/proposal-card"
import { AddDebtForm } from "@/components/debts/add-debt-form"
import { RecordPaymentSheet } from "@/components/debts/record-payment-sheet"
import { PaywallSheet } from "@/components/states/paywall-sheet"
import { ActivityLine } from "@/components/chat/activity-line"
import { AttachmentTray } from "@/components/chat/attachment-tray"
import { ChatTopBar } from "@/components/chat/chat-top-bar"
import { MessageBubble } from "@/components/chat/message-bubble"
import { SuggestedPrompt } from "@/components/chat/suggested-prompt"
import { VoiceButton } from "@/components/chat/voice-button"
import { BottomNav, type NavTab } from "@/components/nav/bottom-nav"
import { NudgeRow } from "@/components/nav/nudge-row"
import { TopBar } from "@/components/nav/top-bar"
import { BarTrend } from "@/components/charts/bar-trend"
import { EmptyState } from "@/components/states/empty-state"
import { ErrorState } from "@/components/states/error-state"
import { OfflineBanner } from "@/components/states/offline-banner"
import { UpgradePrompt } from "@/components/states/upgrade-prompt"

function Section({
  title,
  note,
  children,
}: {
  title: string
  note?: string
  children: React.ReactNode
}) {
  return (
    <section className="flex flex-col gap-4 border-t border-border py-10">
      <div className="flex flex-col gap-1">
        <h2 className="text-h3 text-text">{title}</h2>
        {note && <p className="max-w-prose text-body-sm text-text-muted">{note}</p>}
      </div>
      {children}
    </section>
  )
}

const TREND = [
  { label: "Feb", value: 60 },
  { label: "Mar", value: 85 },
  { label: "Apr", value: 45 },
  { label: "May", value: 95 },
  { label: "Jun", value: 110 },
  { label: "Jul", value: 130, highlighted: true },
]

export default function DesignSystemPage() {
  const [tab, setTab] = React.useState<NavTab>("home")
  const [draft, setDraft] = React.useState("")
  const [recording, setRecording] = React.useState(false)
  const [selectOpen, setSelectOpen] = React.useState(false)
  const [category, setCategory] = React.useState<string | undefined>("Groceries")
  const [period, setPeriod] = React.useState("month")
  const [qty, setQty] = React.useState(2)
  const [on, setOn] = React.useState(true)
  const [pick, setPick] = React.useState("a")
  const [due, setDue] = React.useState<Date | undefined>()
  const [calMonth, setCalMonth] = React.useState(() => new Date())

  /**
   * A short WAV, synthesised in the browser so the audio attachment has something
   * real to play. Committing a binary fixture for a demo page would be worse; this
   * builds an 8-second 220Hz tone with a slow tremolo, which makes the waveform's
   * progress fill easy to follow by ear as well as by eye.
   */
  const [demoAudio, setDemoAudio] = React.useState<string | null>(null)
  React.useEffect(() => {
    const rate = 8000
    const seconds = 8
    const samples = rate * seconds
    const buffer = new ArrayBuffer(44 + samples * 2)
    const view = new DataView(buffer)
    const ascii = (offset: string, at: number) => {
      for (let i = 0; i < offset.length; i++)
        view.setUint8(at + i, offset.charCodeAt(i))
    }
    // Minimal 16-bit mono PCM WAV header.
    ascii("RIFF", 0)
    view.setUint32(4, 36 + samples * 2, true)
    ascii("WAVE", 8)
    ascii("fmt ", 12)
    view.setUint32(16, 16, true)
    view.setUint16(20, 1, true)
    view.setUint16(22, 1, true)
    view.setUint32(24, rate, true)
    view.setUint32(28, rate * 2, true)
    view.setUint16(32, 2, true)
    view.setUint16(34, 16, true)
    ascii("data", 36)
    view.setUint32(40, samples * 2, true)
    for (let i = 0; i < samples; i++) {
      const t = i / rate
      const tremolo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.8 * t)
      const value = Math.sin(2 * Math.PI * 220 * t) * tremolo * 0.25
      view.setInt16(44 + i * 2, value * 0x7fff, true)
    }
    const url = URL.createObjectURL(new Blob([buffer], { type: "audio/wav" }))
    setDemoAudio(url)
    return () => URL.revokeObjectURL(url)
  }, [])

  return (
    <div className="min-h-dvh bg-bg pb-64">
      <div className="mx-auto flex w-full max-w-3xl flex-col px-6">
        <header className="py-10">
          <h1 className="text-display-l text-text">Design system</h1>
          <p className="mt-2 text-body text-text-muted">
            The components that can only be judged in motion or in context.
          </p>
        </header>

        <Section
          title="Liquid glass over content"
          note="The bar and composer are pinned at the bottom of this page. Scroll — content passes underneath them. The material only proves itself over dense, colourful content, never over a blank page."
        >
          <div className="flex flex-col gap-3">
            {[
              "bg-accent",
              "bg-ink",
              "bg-success-fill",
              "bg-warning-fill",
              "bg-danger-fill",
            ].map((tone) => (
              <div
                key={tone}
                className={`flex h-16 items-center px-4 text-label text-white ${tone}`}
              >
                Scroll this strip under the glass bar
              </div>
            ))}
          </div>
        </Section>

        <Section
          title="Recording and playback"
          note="Recording loops because it signals liveness. Playback does NOT dance — the meter fills in step with the audio, because progress is information, not decoration."
        >
          <div className="flex flex-wrap items-center gap-6">
            <VoiceButton
              state={recording ? "recording" : "idle"}
              onStart={() => setRecording(true)}
              onStop={() => setRecording(false)}
            />
            <VoiceButton state="processing" />
            {/* A real playable clip, so the play/pause toggle, the waveform
                filling in step with the audio, and the elapsed counter are all
                genuinely exercised — with no `src` the control is inert and the
                interaction cannot be judged. Generated in-browser rather than
                committed as a fixture. */}
            <AttachmentPreview
              type="audio"
              src={demoAudio ?? undefined}
              duration="0:12"
              onRemove={() => {}}
            />
            <AttachmentPreview
              type="document"
              name="receipt.pdf"
              onRemove={() => {}}
            />
            {/* The Image variant — a real file, so the object-cover crop and the
                overhanging remove control are both actually exercised. */}
            <AttachmentPreview
              type="image"
              src="/brand/spry-icon-light.svg"
              name="Receipt photo"
              onRemove={() => {}}
            />
          </div>
        </Section>

        <Section
          title="Coach"
          note="Live state lives in the thread, not the header — so it joins the transcript. One shimmer across mark, icon and label."
        >
          {/* The header carries the THREAD TITLE — nothing that changes while you
              watch. No back button: BottomNav's Back variant owns that, at thumb
              height. `more` opens a real menu; try it. The second bar shows an
              empty thread, where `add` has nothing to do and is disabled, and a
              free plan, where Export carries a lock. */}
          <div className="flex flex-col gap-6">
            <ChatTopBar
              title="Food spend, last 3 months"
              onNewThread={() => {}}
              onHistory={() => {}}
              onRename={() => {}}
              onExport={() => {}}
              onDelete={() => {}}
            />
            <ChatTopBar
              title="New conversation"
              isEmpty
              onNewThread={() => {}}
              onHistory={() => {}}
              onRename={() => {}}
              onExport={() => {}}
              canExport={false}
              onDelete={() => {}}
            />
          </div>

          {/* The picker behind the Composer's attach control. Two states: before
              the alias is known, and with it — where the alias truncates beside a
              Copy button rather than wrapping mid-token. */}
          <div className="flex flex-col gap-6">
            {/* Before the alias exists, and after. The email rows read "Set up"
                until there is one to show. */}
            <AttachmentTray
              onCamera={() => {}}
              onPhotos={() => {}}
              onFiles={() => {}}
              onTransactionEmail={() => {}}
              onStatementEmail={() => {}}
              onClose={() => {}}
            />
            <AttachmentTray
              alias="u-7f3a9c2e4b1d@in.usespry.xyz"
              onCamera={() => {}}
              onPhotos={() => {}}
              onFiles={() => {}}
              onTransactionEmail={() => {}}
              onStatementEmail={() => {}}
              onClose={() => {}}
            />
          </div>

          {/* The coach's live state, in the thread rather than the header — so it
              joins the transcript and becomes the audit trail for an agent that can
              write. The mark/glyph rotates and the label shimmers while live; both
              stop when the line resolves. */}
          <div className="flex max-w-md flex-col gap-1">
            <ActivityLine kind="thinking">Thinking</ActivityLine>
            <ActivityLine kind="reading">Reading your receipt</ActivityLine>
            <ActivityLine kind="searching">
              Searching 412 transactions for “uber”
            </ActivityLine>
            <ActivityLine kind="acting">Updating your japa fund</ActivityLine>
            <ActivityLine kind="done">
              Added ₦20,000 to Japa fund — now ₦145,000 of ₦800,000
            </ActivityLine>
            <ActivityLine kind="failed">
              Couldn’t reach your goal — try again?
            </ActivityLine>
          </div>

          <div className="flex max-w-md flex-col gap-3">
            <MessageBubble role="user">
              How much did I spend on food this week?
            </MessageBubble>
            <MessageBubble
              role="coach"
              citation="Based on 12 transactions"
            >
              You spent ₦18,000 on food this week, 20% below your budget.
            </MessageBubble>
            {/*
              No TypingIndicator here. `ActivityLine kind="thinking"` says the same
              thing and says it better: it names what is happening, and it stays in
              the transcript as a record. Two "the coach is working" signals in one
              thread is one too many — the dots component remains in the DS for a
              plain non-agentic wait, but the coach surface uses ActivityLine.
            */}
            <div className="flex flex-wrap gap-2">
              <SuggestedPrompt onSelect={() => {}}>
                How much did I save this month?
              </SuggestedPrompt>
            </div>
          </div>
        </Section>

        <Section
          title="Menus"
          note="Origin-aware: the surface scales from its trigger, never from the centre."
        >
          <div className="flex flex-wrap items-start gap-6">
            <SelectTrigger
              label="Category"
              value={category}
              open={selectOpen}
              onClick={() => setSelectOpen((v) => !v)}
              className="w-56"
            >
              <Menu>
                {(
                  [
                    { value: "Groceries", icon: "shopping-bag" },
                    { value: "Transport", icon: "money-send" },
                  ] as const
                ).map((opt) => (
                  <MenuItem
                    key={opt.value}
                    icon={opt.icon}
                    selected={category === opt.value}
                    onClick={() => {
                      setCategory(opt.value)
                      setSelectOpen(false)
                    }}
                  >
                    {opt.value}
                  </MenuItem>
                ))}
                <MenuSeparator />
                <ActionMenuItem
                  icon="close-circle"
                  destructive
                  onClick={() => {
                    setCategory(undefined)
                    setSelectOpen(false)
                  }}
                >
                  Clear category
                </ActionMenuItem>
              </Menu>
            </SelectTrigger>
          </div>
        </Section>

        <Section
          title="Dates"
          note="A month grid is a reading task before it is a picking task, so cells don't animate and stepping months is instant. The picker's calendar floats rather than pushing the form down."
        >
          <div className="flex flex-wrap items-start gap-8">
            <DatePickerTrigger
              label="Due date"
              value={due}
              onChange={setDue}
              helperText="Optional — we'll remind you before it's due."
              className="w-56"
            />
            <Calendar
              month={calMonth}
              onMonthChange={setCalMonth}
              selected={due}
              onSelect={setDue}
            />
          </div>
        </Section>

        <Section
          title="Sheets"
          note="All four share one shell — radius 24, a 40×4 grabber, 12/20/20/20 padding. The grabber is the affordance that says 'this drags away', so it must be identical everywhere."
        >
          <div className="flex flex-wrap items-start gap-6">
            <div className="w-80 overflow-hidden rounded-t-3xl shadow-card">
              <RecordPaymentSheet
                counterparty="John Doe"
                outstandingMinor={2_500_000}
                onClose={() => {}}
                onSubmit={() => {}}
                onMarkSettled={() => {}}
                onWriteOff={() => {}}
              />
            </div>
            <div className="w-80 overflow-hidden rounded-t-3xl shadow-card">
              <PaywallSheet
                feature="tax"
                requiredPlan="pro"
                tiers={[
                  { tier: "plus", amountMinor: 250_000, currency: "NGN", period: "monthly" },
                  { tier: "pro", amountMinor: 500_000, currency: "NGN", period: "monthly" },
                ]}
                onUpgrade={() => {}}
                onClose={() => {}}
              />
            </div>
            <div className="w-80 overflow-hidden rounded-t-3xl shadow-card">
              <AddDebtForm onSubmit={() => {}} onClose={() => {}} />
            </div>
          </div>
        </Section>

        <Section
          title="Review before save"
          note="The card between the AI's guess and the ledger. Nothing is written until Confirm, and Reject is quiet rather than red — rejecting a wrong guess is the expected path and destroys nothing."
        >
          <div className="max-w-sm">
            <ProposalCard
              merchant="Shoprite Lekki"
              amount="12,400"
              category={{ name: "Groceries", rank: "primary" }}
              onConfirm={() => {}}
              onEdit={() => {}}
              onReject={() => {}}
            />
          </div>
        </Section>

        <Section title="Money">
          <div className="flex flex-wrap items-center gap-6">
            <AmountText amount="25,000" currency="₦" direction="in" size="lg" />
            <AmountText amount="12,400" currency="₦" direction="out" />
            <AmountText amount="84,200" currency="₦" />
            <CategoryChip name="Groceries" rank="primary" />
            <CategoryChip name="Transport" rank="secondary" />
            <CategoryChip name="Other" rank="other" />
          </div>

          <div className="flex flex-col divide-y divide-border rounded-2xl bg-surface">
            <TxnRow
              merchant="Shoprite Lekki"
              date="Today, 2:30 PM"
              amount="12,400"
              currency="₦"
              direction="out"
              category={{ name: "Groceries", rank: "primary" }}
              source="receipt"
            />
            <TxnRow
              merchant="Client payout"
              date="Yesterday"
              amount="185,000"
              currency="₦"
              direction="in"
              state="pending"
              category={{ name: "Income", rank: "secondary" }}
            />
          </div>

          {/* `items-start`: grid items stretch by default, which would make the
              plain Stat card match the taller Insight card beside it. These
              cards hug their content. */}
          <div className="grid items-start gap-4 sm:grid-cols-2">
            <StatCard title="Total Spent" value="₦84,200" caption="This week" />
            <InsightCard actionLabel="View details" onAction={() => {}}>
              You spent 20% more on transport this week.
            </InsightCard>
            {/* Kobo, not formatted strings — the bar is derived from these, so it cannot
                disagree with the figures printed under it. 15,000,000 kobo = ₦150,000. */}
            <GoalCard
              name="Emergency Fund"
              savedKobo={15_000_000}
              targetKobo={25_000_000}
              projectedDate="On track — projected Dec 2026"
            />
            <Card variant="glass" className="min-h-32">
              <p className="text-label text-text">Glass card</p>
              <p className="text-body-sm text-text-muted">
                Same material as the chrome.
              </p>
            </Card>
          </div>

          <div className="flex flex-col gap-6">
            {/* Kobo. The bar is derived from these, so it cannot disagree with the
                figures beside it — and `state` is still the caller's call, since where
                "near" begins is a product decision rather than arithmetic. */}
            <BudgetBar category="Food" spentKobo={1_800_000} limitKobo={3_000_000} />
            <BudgetBar category="Transport" spentKobo={2_600_000} limitKobo={3_000_000} />
            <BudgetBar category="Fun" spentKobo={3_400_000} limitKobo={3_000_000} />
          </div>

          <div className="flex flex-col divide-y divide-border rounded-2xl bg-surface">
            <DebtRow
              counterparty="John Doe"
              outstanding="25,000"
              direction="owedToMe"
              status="open"
              dueDate="Due Aug 15, 2026"
            />
            <DebtRow
              counterparty="Ada Lovelace"
              outstanding="8,000"
              direction="iOwe"
              status="overdue"
              dueDate="Due Jul 2, 2026"
            />
          </div>
        </Section>

        <Section title="Controls" note="Press feedback fires on pointer-down.">
          <div className="flex flex-wrap items-center gap-3">
            <Button variant="primary">Primary</Button>
            <Button variant="ink">Ink</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="quiet">Quiet</Button>
            <Button variant="destructive">Delete goal</Button>
          </div>
          <div className="flex flex-wrap items-center gap-6">
            <Toggle label="Notifications" checked={on} onCheckedChange={setOn} />
            <Checkbox label="Mark settled" defaultChecked />
            <Checkbox label="Indeterminate" indeterminate />
            <Stepper value={qty} onValueChange={setQty} label="Months" min={1} max={12} />
          </div>
          <RadioGroup value={pick} onValueChange={(v) => setPick(String(v))} orientation="horizontal">
            <Radio value="a" label="Owed to me" />
            <Radio value="b" label="I owe" />
          </RadioGroup>
          {/* Figma's segments carry a leading icon slot — shown here, since the
              variants in the file all use it. */}
          <SegmentedControl
            segments={[
              {
                value: "week",
                label: "Week",
                icon: <Icon name="calendar" />,
              },
              {
                value: "month",
                label: "Month",
                icon: <Icon name="calendar" />,
              },
              {
                value: "year",
                label: "Year",
                icon: <Icon name="calendar" />,
              },
            ]}
            value={period}
            onValueChange={setPeriod}
            label="Period"
            className="max-w-sm"
          />
          <Slider label="Budget" defaultValue={40} className="max-w-sm" />
          {/* Chips carry a leading icon slot — exercised here, since Figma's
              variants use it and a bare chip never tests it. */}
          <div className="flex flex-wrap gap-3">
            <Chip icon={<Icon name="magicpen" />}>Assist</Chip>
            <Chip
              selected
              onSelect={() => {}}
              icon={<Icon name="tick-circle" weight="bulk" />}
            >
              Selected filter
            </Chip>
            <Chip variant="input" onRemove={() => {}} icon={<Icon name="wallet-add" />}>
              Removable
            </Chip>
          </div>

          {/* Badges likewise: subtle + solid, with and without an icon. Status
              must never rest on colour alone, so the icon slot matters. */}
          <div className="flex flex-wrap gap-3">
            {(
              [
                { scale: "neutral", icon: "tick-circle" },
                { scale: "info", icon: "chart" },
                { scale: "success", icon: "tick-circle" },
                { scale: "warning", icon: "warning-2" },
                { scale: "danger", icon: "close-circle" },
              ] as const
            ).map((b) => (
              <Badge key={b.scale} scale={b.scale}>
                <Icon name={b.icon} className="size-3.5" />
                {b.scale}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {(["neutral", "info", "success", "warning", "danger"] as const).map((s) => (
              <Badge key={s} scale={s} variant="solid">
                {s}
              </Badge>
            ))}
          </div>
          <div className="flex flex-wrap gap-3">
            {(["neutral", "success", "danger"] as const).map((s) => (
              <Badge key={s} scale={s} dot>
                {s} dot
              </Badge>
            ))}
          </div>
          <Input
            label="Amount"
            variant="amount"
            placeholder="0"
            leading={<span className="text-body">₦</span>}
            className="max-w-sm"
          />
          <Input
            label="Email"
            error
            defaultValue="not-an-email"
            helperText="Enter a valid email address."
            className="max-w-sm"
          />
        </Section>

        <Section title="Charts" note="Colour encodes rank only — blue current, ink second, muted rest.">
          <BarTrend data={TREND} caption="Spend per month, highest in July" />
        </Section>

        <Section title="Chrome and states">
          <TopBar title="Insights" supportingText="This month" onMore={() => {}} />
          <TopBar title="Record payment" onMore={() => {}} />
          <OfflineBanner />
          <div className="flex flex-col gap-3">
            {(["neutral", "success", "warning", "danger"] as const).map((s) => (
              <Toast key={s} scale={s} message="Changes saved." onDismiss={() => {}} />
            ))}
          </div>
          <UpgradePrompt currentPlan="Free" requiredPlan="Pro" onUpgrade={() => {}} />
          <div className="flex flex-col divide-y divide-border">
            <NudgeRow
              kind="budget_over"
              title="You're over your Food budget"
              body="₦34,000 spent of ₦30,000."
              timestamp="2h"
              unread
            />
            <NudgeRow
              kind="debt_due"
              title="John Doe owes you ₦25,000"
              body="Due in 3 days."
              timestamp="1d"
            />
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <EmptyState
              context="noTxns"
              action={<Button variant="primary">Add expense</Button>}
            />
            <ErrorState onRetry={() => {}} />
          </div>
        </Section>
      </div>

      {/* Pinned so the glass has real content passing beneath it. */}
      <div className="fixed inset-x-0 bottom-0 mx-auto w-full max-w-md px-4">
        <BottomNav
          active={tab}
          onNavigate={setTab}
          composer={
            <Composer
              value={draft}
              onValueChange={setDraft}
              onSubmit={() => setDraft("")}
              state={recording ? "recording" : draft ? "typing" : "idle"}
              onVoiceStart={() => setRecording(true)}
              onVoiceStop={() => setRecording(false)}
              onVoiceCancel={() => setRecording(false)}
            />
          }
        />
      </div>
    </div>
  )
}
