/**
 * RecordPaymentSheet — Figma: `RecordPaymentSheet` (COMPONENT)
 *
 * Per the Figma CSS: the shared sheet shell (radius 24, `bg-elevated`,
 * 12/20/20/20 padding, 16px gap, 40×4 grabber), a `Mobile/Heading/H4` title with
 * a 24px close, an "Outstanding" figure, an amount Input, and the actions.
 *
 * ── THE RESULTING BALANCE IS THE POINT ───────────────────────────────────────
 * The sheet shows what will be left AFTER this payment, updating as the user
 * types. Recording a part-payment against a debt is arithmetic done under mild
 * social pressure — "does this clear it?" is the actual question, and making the
 * user do the subtraction is where mistakes come from.
 *
 * "Write off" is destructive and separated from the primary action: it forgives
 * the remainder, which is not something to land on by mistap. It reads as a quiet
 * link rather than a red button, because forgiving a small balance is a normal
 * kindness, not an alarm.
 * ─────────────────────────────────────────────────────────────────────────────
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { SheetShell } from "@/components/ui/sheet-shell"
import { AmountText } from "@/components/money/amount-text"

export type RecordPaymentSheetProps = {
  counterparty?: string
  /** Outstanding balance in MINOR units, so the arithmetic below is exact. */
  outstandingMinor: number
  currency?: string
  /** Locale for formatting. */
  locale?: string
  onSubmit?: (amountMinor: number) => void
  onMarkSettled?: () => void
  onWriteOff?: () => void
  onClose?: () => void
  className?: string
}

/** Minor units → a grouped display string. */
function format(minor: number, locale: string): string {
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: minor % 100 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(minor / 100)
}

/** A typed amount → minor units. Tolerates thousands separators. */
function parseMinor(input: string): number {
  const cleaned = input.replace(/,/g, "").trim()
  if (!cleaned) return 0
  const major = Number.parseFloat(cleaned)
  return Number.isFinite(major) ? Math.round(major * 100) : 0
}

function RecordPaymentSheet({
  counterparty,
  outstandingMinor,
  currency = "₦",
  locale = "en-NG",
  onSubmit,
  onMarkSettled,
  onWriteOff,
  onClose,
  className,
}: RecordPaymentSheetProps) {
  const [raw, setRaw] = React.useState("")
  const paidMinor = parseMinor(raw)

  // Clamped, so an over-payment shows a zero balance rather than a negative one —
  // paying more than you owe leaves nothing owing, it does not owe you money.
  const remainingMinor = Math.max(0, outstandingMinor - paidMinor)
  const overpaying = paidMinor > outstandingMinor
  const settles = paidMinor > 0 && remainingMinor === 0

  return (
    <SheetShell
      title="Record Payment"
      onClose={onClose}
      className={cn(className)}
    >
      <div className="flex w-full flex-col gap-1">
        <span className="text-caption text-text-muted">
          {counterparty ? `Outstanding — ${counterparty}` : "Outstanding"}
        </span>
        <AmountText
          amount={format(outstandingMinor, locale)}
          currency={currency}
          size="lg"
        />
      </div>

      <Input
        label="Amount paid"
        variant="amount"
        placeholder="0"
        value={raw}
        onChange={(event) => setRaw(event.target.value)}
        leading={<span className="text-body">{currency}</span>}
        error={overpaying}
        helperText={
          overpaying
            ? "That is more than the outstanding balance."
            : undefined
        }
        className="w-full"
      />

      {/* The answer to "does this clear it?", so the user never subtracts. */}
      <div className="flex w-full items-center justify-between gap-2">
        <span className="text-caption text-text-muted">
          {settles ? "This settles the debt" : "Remaining after payment"}
        </span>
        <AmountText
          amount={format(remainingMinor, locale)}
          currency={currency}
          size="md"
        />
      </div>

      <div className="flex w-full flex-col gap-2">
        <Button
          variant="primary"
          size="md"
          disabled={paidMinor <= 0 || overpaying}
          onClick={() => onSubmit?.(paidMinor)}
          className="w-full"
        >
          {settles ? "Record and settle" : "Record payment"}
        </Button>

        <div className="flex w-full items-center justify-between gap-2">
          <Button variant="ghost" size="sm" onClick={onMarkSettled}>
            Mark settled
          </Button>
          {/* Separated from the primary and quiet by design: forgiving a balance
              is normal, but it must not be a mistap away. */}
          <button
            type="button"
            onClick={onWriteOff}
            className={cn(
              "rounded-lg px-2 py-1 text-label text-danger-text",
              "transition-[color,transform] duration-(--duration-press) ease-out",
              "hover:text-danger-fill active:scale-[0.97]",
              "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
            )}
          >
            Write off
          </button>
        </div>
      </div>
    </SheetShell>
  )
}

export { RecordPaymentSheet }
