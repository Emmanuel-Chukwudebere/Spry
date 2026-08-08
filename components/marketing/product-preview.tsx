/**
 * ProductPreview — the hero's phone mockup.
 *
 * Assembled from REAL design-system components (BalanceHero, TxnRow, BarTrend,
 * BottomNav, CoachAvatar) rather than hand-drawn divs. That is the point: the
 * landing page's screenshot cannot drift from the product, because it IS the
 * product's components with sample data.
 *
 * Presentational only — the nav is inert, so it takes an `active` tab and a
 * no-op handler rather than pretending to route.
 */
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"
import { BalanceHero } from "@/components/money/balance-hero"
import { BarTrend } from "@/components/charts/bar-trend"
import { TxnRow } from "@/components/money/txn-row"
import { CoachAvatar } from "@/components/chat/coach-avatar"

/** Illustrative figures — not derived from any real account. */
const TREND = [
  { label: "Mon", value: 18 },
  { label: "Tue", value: 31 },
  { label: "Wed", value: 24 },
  { label: "Thu", value: 42 },
  { label: "Fri", value: 35 },
  { label: "Sat", value: 52, highlighted: true },
  { label: "Sun", value: 45 },
]

function ProductPreview({ className }: { className?: string }) {
  return (
    <div
      className={cn("relative flex items-center justify-center", className)}
      // The whole mock is decorative: the copy beside it carries the meaning,
      // and reading out sample transactions would only add noise.
      aria-hidden
    >
      {/* Soft accent wash behind the device. */}
      <span className="pointer-events-none absolute size-72 rounded-full bg-info-surface blur-3xl sm:size-96" />

      <div
        className={cn(
          "relative w-[17.5rem] rounded-[2.5rem] border-[0.5rem] border-surface-3 bg-surface p-5",
          "shadow-raised",
          "rotate-[3deg] transition-transform duration-500 hover:rotate-0",
        )}
      >
        {/* Notch */}
        <span className="absolute left-1/2 top-2 h-4 w-16 -translate-x-1/2 rounded-full bg-surface-3" />

        <div className="mt-5 flex flex-col gap-4">
          <div className="flex items-center justify-between">
            <p className="text-caption text-text-muted">Good morning, Alex</p>
            <CoachAvatar size="sm" />
          </div>

          {/* `scale="compact"`: the device frame is a fixed 280px at every
              viewport, so Display/2XL's desktop step-up would overflow it. */}
          <BalanceHero
            balance="₦482,050"
            income="145,000"
            expense="62,400"
            scale="compact"
          />

          <BarTrend
            data={TREND}
            caption="Daily spend this week, highest on Saturday"
          />

          <div className="flex flex-col divide-y divide-border">
            <TxnRow
              merchant="Shoprite"
              date="Today, 2:30 PM"
              amount="12,400"
              currency="₦"
              direction="out"
              category={{
                name: "Groceries",
                icon: <Icon name="shopping-bag" className="size-3" />,
                rank: "primary",
              }}
              sourceIcon={<Icon name="receipt-item" />}
              className="p-0"
            />
            <TxnRow
              merchant="Client payout"
              date="Yesterday"
              amount="185,000"
              currency="₦"
              direction="in"
              category={{
                name: "Income",
                icon: <Icon name="money-recive" className="size-3" />,
                rank: "secondary",
              }}
              sourceIcon={<Icon name="message-text" />}
              className="p-0"
            />
          </div>
        </div>
      </div>
    </div>
  )
}

export { ProductPreview }
