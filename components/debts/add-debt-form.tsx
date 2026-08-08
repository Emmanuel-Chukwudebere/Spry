/**
 * AddDebtForm — Figma: `AddDebtForm` (COMPONENT)
 *
 * A bottom sheet: a direction SegmentedControl, the counterparty, the principal,
 * a due date, an optional note, and submit.
 *
 * ── DIRECTION IS THE FIRST FIELD, AND IT IS NEVER A DEFAULT ──────────────────
 * "They owe me" vs "I owe them" is the one thing this form cannot get wrong, and
 * it changes the meaning of every field beneath it. So it leads, it is a
 * SegmentedControl rather than a toggle (both options visible, neither implied),
 * and the labels are the full phrases rather than "In"/"Out".
 *
 * The submit label restates the direction — "Add what they owe you" — so the last
 * thing a user reads before committing is the same fact they chose first. A
 * generic "Save" would let a mis-tapped segment through silently.
 * ─────────────────────────────────────────────────────────────────────────────
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { DatePickerTrigger } from "@/components/ui/date-picker-trigger"
import { Icon } from "@/components/ui/icon"
import { Input } from "@/components/ui/input"
import { SegmentedControl } from "@/components/ui/segmented-control"
import { SheetShell } from "@/components/ui/sheet-shell"
import { Textarea } from "@/components/ui/textarea"
import type { DebtDirection } from "@/components/debts/debt-row"

export type AddDebtValue = {
  direction: DebtDirection
  counterparty: string
  /** Integer minor units. */
  principalMinor: number
  dueDate?: Date
  note?: string
}

export type AddDebtFormProps = {
  currency?: string
  onSubmit?: (value: AddDebtValue) => void
  onClose?: () => void
  className?: string
}

/**
 * The same glyphs DebtRow uses for direction, so the choice made here and the row
 * it produces are visibly the same fact. Figma's segments carry a `search-normal`
 * placeholder in the icon slot — an instance-swap default, not a real choice.
 */
const DIRECTIONS = [
  {
    value: "owedToMe" as const,
    label: "Owed to me",
    icon: <Icon name="receive-square-2" />,
  },
  {
    value: "iOwe" as const,
    label: "I owe",
    icon: <Icon name="send-square-2" />,
  },
]

/** A typed amount → minor units. Tolerates thousands separators. */
function parseMinor(input: string): number {
  const cleaned = input.replace(/,/g, "").trim()
  if (!cleaned) return 0
  const major = Number.parseFloat(cleaned)
  return Number.isFinite(major) ? Math.round(major * 100) : 0
}

function AddDebtForm({
  currency = "₦",
  onSubmit,
  onClose,
  className,
}: AddDebtFormProps) {
  const [direction, setDirection] = React.useState<DebtDirection>("owedToMe")
  const [counterparty, setCounterparty] = React.useState("")
  const [principal, setPrincipal] = React.useState("")
  const [dueDate, setDueDate] = React.useState<Date | undefined>()
  const [note, setNote] = React.useState("")

  const principalMinor = parseMinor(principal)
  const valid = counterparty.trim().length > 0 && principalMinor > 0

  const submitLabel =
    direction === "owedToMe" ? "Add what they owe you" : "Add what you owe"

  return (
    <SheetShell title="Add a debt" onClose={onClose} className={cn(className)}>
      <form
        className="flex w-full flex-col gap-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (!valid) return
          onSubmit?.({
            direction,
            counterparty: counterparty.trim(),
            principalMinor,
            dueDate,
            note: note.trim() || undefined,
          })
        }}
      >
        {/* Leads the form: it changes what every field below MEANS. */}
        <SegmentedControl
          segments={DIRECTIONS}
          value={direction}
          onValueChange={setDirection}
          label="Who owes who"
        />

        <Input
          label={direction === "owedToMe" ? "Who owes you" : "Who you owe"}
          placeholder="Name"
          value={counterparty}
          onChange={(event) => setCounterparty(event.target.value)}
          autoComplete="off"
        />

        <Input
          label="Amount"
          variant="amount"
          placeholder="0"
          value={principal}
          onChange={(event) => setPrincipal(event.target.value)}
          leading={<span className="text-body">{currency}</span>}
        />

        <DatePickerTrigger
          label="Due date"
          value={dueDate}
          onChange={setDueDate}
          // No past due dates: a debt created as already overdue is almost always
          // a mis-pick, and the nudge jobs would fire on it immediately.
          minDate={new Date()}
          helperText="Optional — we'll remind you before it's due."
        />

        <Textarea
          label="Note"
          placeholder="What was it for?"
          value={note}
          onChange={(event) => setNote(event.target.value)}
          maxLength={200}
          showCount
        />

        {/* Restates the direction, so the last thing read before committing is
            the same fact chosen first. */}
        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={!valid}
          className="w-full"
        >
          {submitLabel}
        </Button>
      </form>
    </SheetShell>
  )
}

export { AddDebtForm }
