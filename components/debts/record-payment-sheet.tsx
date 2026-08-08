/**
 * RecordPaymentSheet — Figma: `RecordPaymentSheet` (COMPONENT)
 *
 * Per the Figma CSS: the shared sheet shell (radius 24, `bg-elevated`,
 * 12/20/20/20 padding, 16px gap, 40×4 grabber), then
 *   Header       `Mobile/Heading/H4` title (flex-1) + a 24px close
 *   Outstanding  a `Mobile/Caption` label over AmountText(Neutral, Large)
 *   Input        Input(Type=Amount) with its label and helper text
 *   Actions      a 12px-gap ROW: Write off (Destructive) then Mark Settled
 *                (Primary, flex-1)
 *
 * ── THE RESULTING BALANCE ────────────────────────────────────────────────────
 * The sheet shows what will be left AFTER this payment, updating as you type.
 * Recording a part-payment is arithmetic done under mild social pressure — "does
 * this clear it?" is the actual question, and making the user subtract is where
 * mistakes come from. Figma has no such line; it is added because the alternative
 * is the user doing mental maths against a number they can see but not use.
 *
 * Write off takes the Destructive fill per Figma, and sits at the OPPOSITE end of
 * the row from the primary action. It forgives the remaining balance, which is a
 * normal kindness but not something to land on by mistap — distance is the guard,
 * since a confirm dialog on every write-off would train people to click through.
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
      <div className="flex flex-col items-start gap-1">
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
            : settles
              ? "This settles the debt."
              : "Part payments are fine."
        }
        className="w-full"
      />

      {/* Not in Figma, added deliberately: the answer to "does this clear it?",
          so the user never has to subtract. */}
      {paidMinor > 0 && !overpaying && (
        <div className="flex w-full items-center justify-between gap-2">
          <span className="text-caption text-text-muted">
            Remaining after payment
          </span>
          <AmountText
            amount={format(remainingMinor, locale)}
            currency={currency}
            size="md"
          />
        </div>
      )}

      {/* A row, per Figma — Write off at the far end from the primary action, so
          distance is the guard against a mistap. */}
      <div className="flex w-full items-center gap-3">
        <Button variant="destructive" size="md" onClick={onWriteOff}>
          Write off
        </Button>
        <Button
          variant="primary"
          size="md"
          disabled={overpaying}
          onClick={() =>
            paidMinor > 0 ? onSubmit?.(paidMinor) : onMarkSettled?.()
          }
          className="flex-1"
        >
          {paidMinor > 0 ? "Record payment" : "Mark settled"}
        </Button>
      </div>
    </SheetShell>
  )
}

export { RecordPaymentSheet }
