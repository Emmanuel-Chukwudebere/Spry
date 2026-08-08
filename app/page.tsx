ï»¿/**
 * app/page.tsx Ã¢â‚¬â€ the Spry coming-soon page.
 *
 * Rebuilt on the design system: every colour is a semantic token, every size is
 * a text style, and the hero mock is composed from the real product components
 * (see components/marketing/product-preview.tsx) so it can't drift from what
 * ships. The waitlist form posts to /api/waitlist, which adds the contact to
 * Resend and sends a confirmation.
 *
 * Content preserved from the v0 draft; the visual language is the DS.
 */
import { cn } from "@/lib/utils"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Divider } from "@/components/ui/divider"
import { Icon, type IconName } from "@/components/ui/icon"
import { Logo } from "@/components/ui/logo"
import { ProductPreview } from "@/components/marketing/product-preview"
import { WaitlistForm } from "@/components/marketing/waitlist-form"

/**
 * Ã¢â€â‚¬Ã¢â€â‚¬ COPY: read docs/Brand-Language.md before editing Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
 *
 * Spry is a money COACH, so the page speaks as one: second person, present
 * tense, the mechanism before the mood, and the grow-wealth vocabulary (keep,
 * grow, put to work, forward) Ã¢â‚¬â€ never budget-police vocabulary (cut, restrict,
 * overspend, discipline).
 *
 * Two rules do most of the work here:
 *   1. Say what Spry DOES, not how it makes you feel. "A calmer way to see your
 *      money" is a mood any finance app could claim; "forward a bank alert and
 *      it's logged" is a claim only this one can make.
 *   2. Quantify (Ã‚Â§3.4). A benefit with a Ã¢â€šÂ¦ figure attached is believable; the
 *      same benefit in the abstract is marketing.
 * Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
 */

/** The three capture paths Ã¢â‚¬â€ the actual differentiator, so they lead. */
const FEATURES = [
  {
    label: "You never log a thing",
    copy: "Forward a bank alert, snap a receipt, or say it out loud. Spry reads it and sorts it.",
  },
  {
    label: "You see what you kept",
    copy: "Not a wall of charts Ã¢â‚¬â€ the number that matters, and where it quietly went.",
  },
  {
    label: "You get the next move",
    copy: "Spry spots the leak, the deduction, the bill coming Ã¢â‚¬â€ while there's still time to act.",
  },
]

/**
 * The self-select moment from the brief (Ã‚Â§2). Six real money SHAPES, not six
 * demographics Ã¢â‚¬â€ what matters is whether income is predictable, lumpy, daily
 * cash, or in another currency, because that's what changes how Spry helps.
 *
 * Deliberately not geo-gated and deliberately not salary-first: most of the
 * people Spry is for don't collect a salary at all.
 */
/**
 * The self-select moment from the brief (Ã‚Â§2). Each card names the PERSON in its
 * eyebrow and their money problem in the title, because a visitor scanning for
 * themselves looks for the label, not the mechanic.
 *
 * Deliberately not salary-first: most of the people Spry is for don't collect a
 * salary at all. Traders, market sellers and self-employed entrepreneurs lead.
 * And deliberately not geo-gated Ã¢â‚¬â€ the naira examples are proof it works, not a
 * statement of who may use it.
 */
const AUDIENCE = [
  {
    eyebrow: "Traders & market sellers",
    title: "Cash in, cash out, all day.",
    copy: "No time to type between customers. Say the sale out loud and keep moving Ã¢â‚¬â€ Spry totals your day and tells you what was actually profit.",
  },
  {
    eyebrow: "Self-employed & founders",
    title: "Your money and the business's money.",
    copy: "One account doing two jobs. Spry keeps them apart, so you know what's genuinely yours to take home this month.",
  },
  {
    eyebrow: "Freelancers",
    title: "Income that never lands the same twice.",
    copy: "Spry smooths the lumpy months and sets aside what the tax will want, before you've spent it.",
  },
  {
    eyebrow: "Hustling on the side",
    title: "Two incomes, one picture.",
    copy: "The salary and the side thing, counted together Ã¢â‚¬â€ so you can see which one is actually growing.",
  },
  {
    eyebrow: "Salary earners",
    title: "Know where it goes before it's gone.",
    copy: "What's left, what's already promised, and the subscriptions you forgot you were paying for.",
  },
  {
    eyebrow: "Students",
    title: "Small money counts the most.",
    copy: "Allowance, small gigs, one good month. Spry makes Ã¢â€šÂ¦5,000 go further by showing you where it actually went.",
  },
  {
    eyebrow: "Earning in dollars",
    title: "Don't lose money on the way in.",
    copy: "Spry tracks what your foreign income is really worth after the rate Ã¢â‚¬â€ and flags a bad day to convert.",
  },
  {
    eyebrow: "Supporting family",
    title: "Black tax, counted honestly.",
    copy: "What you send home is not Ã¢â‚¬Å“miscellaneousÃ¢â‚¬Â. Spry names it, plans for it, and still shows you a way forward.",
  },
]

const ROADMAP = [
  { phase: "Now", title: "Capture anything. Spry sorts it." },
  { phase: "Next", title: "A coach that knows your money by name" },
  { phase: "Further", title: "Tax, FX and goals, handled in the background" },
]

const MANIFESTO: { icon: IconName; title: string; copy: string }[] = [
  {
    icon: "magicpen",
    title: "It just knows",
    copy: "Ã¢â‚¬Å“Debit Ã¢â€šÂ¦4,200 UberÃ¢â‚¬Â becomes a sorted, categorised spend. You did nothing.",
  },
  {
    icon: "chart",
    title: "It finds you money",
    copy: "Deductions you'd have missed, subscriptions you'd stopped noticing Ã¢â‚¬â€ counted in naira, not vibes.",
  },
  {
    icon: "tick-circle",
    title: "It never scolds you",
    copy: "No streaks to break, no red warnings. A big week is a big week Ã¢â‚¬â€ here's the move.",
  },
]

/** Small-caps label with the accent dot Ã¢â‚¬â€ sits above every section heading. */
function Eyebrow({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 text-overline text-accent">
      <span aria-hidden className="size-1.5 rounded-full bg-accent" />
      {children}
    </p>
  )
}

/**
 * A section heading in two parts: the setup in ink, the payoff in accent.
 *
 * Ã¢â€â‚¬Ã¢â€â‚¬ WHY THERE IS NO `<br>` Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
 * Every heading used to force its own line break. Measured at 1440px, each
 * accent phrase was 155Ã¢â‚¬â€œ281px WIDER than the column it sat in Ã¢â‚¬â€ so the browser
 * wrapped it again on top of the forced break, and headings came out four and
 * five lines deep with single orphaned words ("Keep more. / Then / grow / more.").
 *
 * A hardcoded break only holds at the one width it was chosen for, and this copy
 * has already outgrown it twice. So the two parts are separate BLOCKS instead:
 * the break is structural, survives any column width, and `text-wrap: balance`
 * evens out whatever wrapping is still needed inside each part.
 * Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬
 */
function SplitHeading({
  as: Tag = "h2",
  id,
  lead,
  accent,
  className,
}: {
  as?: "h1" | "h2"
  id?: string
  lead: string
  accent: string
  className?: string
}) {
  return (
    <Tag id={id} className={cn("text-balance text-text", className)}>
      {/* `block` on each part, so the break is layout rather than a <br> that
          only works at one measure. A trailing space keeps the two words apart
          for a screen reader reading them as one sentence. */}
      <span className="block">{lead} </span>
      <span className="block text-accent">{accent}</span>
    </Tag>
  )
}

export default function Home() {
  return (
    <div className="flex min-h-full flex-col bg-bg">
      {/* Ã¢â€â‚¬Ã¢â€â‚¬ Nav Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
      <nav className="mx-auto flex w-full max-w-[100rem] items-center justify-between px-6 py-6">
        <a href="#top" aria-label="Spry home" className="rounded-lg">
          {/* 26px, not 34. The nav's only other element is a 14px link, and a
              wordmark 2.4Ãƒâ€” the height of everything beside it reads as a logo
              parked on the page rather than part of the bar. 26 keeps the mark
              legible while letting the nav sit quietly under the hero, which is
              where the eye is meant to land. */}
          <Logo height={26} />
        </a>
        <a
          href="#why-spry"
          className="flex items-center gap-1 rounded-lg text-label text-text-muted transition-colors hover:text-text"
        >
          How it works
          <Icon name="arrow-right" className="size-4" />
        </a>
      </nav>

      <main id="top" className="flex-1">
        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Hero Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        {/* Uneven columns, not 50/50. The mock is a fixed 288px device, so an
            equal split gave it ~250px of dead air and starved the headline: at
            76px in a 536px column, "Your money, finally making sense." came out
            as five one-word lines, 400px tall, pushing the form below the fold.
            The text side takes the surplus instead. */}
        <section className="mx-auto grid w-full max-w-[100rem] items-center gap-12 px-6 pb-20 pt-8 lg:grid-cols-[1.15fr_0.85fr] lg:gap-8 lg:pb-28">
          <div className="flex flex-col items-start gap-6">
            <Eyebrow>Your money coach</Eyebrow>

            {/* The brief's locked headline. "Feel good about money" named a
                feeling; this names the outcome, and the accent line carries the
                part that's actually hard to believe. */}
            <SplitHeading
              as="h1"
              lead="Your money,"
              accent="finally making sense."
              className="text-display-2xl"
            />

            <p className="max-w-md text-body-lg text-text-muted">
              No spreadsheets. No logging every naira. Snap it, say it, or
              forward your bank alert Ã¢â‚¬â€ Spry does the rest.
            </p>

            <WaitlistForm />

            <p className="text-caption text-text-faint">
              One email when Spry opens. Nothing in between.
            </p>
          </div>

          <ProductPreview className="min-h-[28rem]" />
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Signal Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        <section aria-label="The Spry promise" className="border-y border-border">
          <div className="mx-auto grid w-full max-w-[100rem] items-center gap-8 px-6 py-16 lg:grid-cols-[1.2fr_0.8fr_1fr] lg:py-20">
            {/* The universal pain, per the brief's Ã‚Â§3 Ã¢â‚¬â€ asked as the visitor
                would actually ask it, before any solution is offered. A <p>, not
                an <h*>: it's a question posed to the reader, not a section label,
                and the page's outline is cleaner without it. */}
            <p className="text-balance text-h1 text-text">
              Where does it{" "}
              <br className="hidden sm:inline" />
              <span className="text-accent">all actually go?</span>
            </p>
            <Divider className="hidden lg:block" />
            <p className="max-w-xs text-body-sm text-text-muted">
              Salary lands, salary leaves. Spry accounts for every naira of it Ã¢â‚¬â€
              without you typing a single one.
            </p>
          </div>
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Features Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        <section
          id="why-spry"
          className="mx-auto grid w-full max-w-[100rem] gap-12 px-6 py-20 lg:grid-cols-[1fr_1.3fr] lg:gap-20 lg:py-28"
        >
          <div className="flex flex-col gap-5">
            <Eyebrow>How it works</Eyebrow>
            <SplitHeading
              lead="You do nothing."
              accent="It just knows."
              className="text-display-l"
            />
          </div>

          <ul className="flex flex-col">
            {FEATURES.map((feature, index) => (
              <li
                key={feature.label}
                className="grid grid-cols-[2.5rem_1fr] gap-4 border-b border-border py-6 first:border-t"
              >
                <span className="text-label-sm text-accent tabular-nums">
                  0{index + 1}
                </span>
                <div className="flex flex-col gap-2">
                  <h3 className="text-h3 text-text">{feature.label}</h3>
                  <p className="max-w-sm text-body-sm text-text-muted">
                    {feature.copy}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Audience Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        {/* Six cards need the full width Ã¢â‚¬â€ this section stacks its heading above
            the grid rather than sharing a row with it, unlike its neighbours. */}
        <section aria-labelledby="audience-title" className="border-t border-border">
          <div className="mx-auto flex w-full max-w-[100rem] flex-col gap-12 px-6 py-20 lg:py-28">
            <div className="flex max-w-xl flex-col gap-5">
              <Eyebrow>However you earn</Eyebrow>
              <SplitHeading
                id="audience-title"
                lead="NobodyÃ¢â‚¬â„¢s money"
                accent="works like a textbook."
                className="text-display-l"
              />
              <p className="text-body-lg text-text-muted">
                Sales, salary, side gigs, allowance, dollars. Spry meets your
                money where it actually is.
              </p>
            </div>

            {/* Eight cards: 2-up on tablet, 4-up on desktop Ã¢â‚¬â€ both divide evenly,
                so no row is left with a gap at its end. `items-start` keeps each
                card hugging its own content rather than stretching to the tallest
                in the row. */}
            <div className="grid items-start gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {AUDIENCE.map((card) => (
                <Card
                  key={card.eyebrow}
                  variant="elevated"
                  className="justify-between gap-6"
                >
                  <p className="text-overline text-accent">{card.eyebrow}</p>
                  <div className="flex flex-col gap-3">
                    <h3 className="text-h4 text-text">{card.title}</h3>
                    <p className="text-body-sm text-text-muted">{card.copy}</p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Opportunity Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        <section aria-labelledby="traction-title" className="border-t border-border">
          <div className="mx-auto grid w-full max-w-[100rem] gap-12 px-6 py-20 lg:grid-cols-2 lg:gap-24 lg:py-28">
            <div className="flex flex-col gap-5">
              <Eyebrow>Why it pays for itself</Eyebrow>
              <SplitHeading
                id="traction-title"
                lead="Spry finds money"
                accent="you already earned."
                className="text-display-l"
              />
            </div>

            <div className="flex max-w-lg flex-col gap-5 self-end">
              {/* Concrete, per Ã‚Â§3.4 of the brand doc Ã¢â‚¬â€ and honest: these are
                  framed as what Spry looks for, not as results we can claim
                  before launch. No fabricated metrics. */}
              <p className="text-body-lg text-text-muted">
                The subscription you stopped using in March. The business expense
                that was deductible all along. The transfer fee you paid twice.
              </p>
              <p className="text-body-lg text-text-muted">
                Spry goes looking for these, tells you what each one is worth in
                naira, and puts it back in your pocket. That&rsquo;s the whole
                bet: it should cost less than it finds.
              </p>
              <a
                href="#join"
                className="inline-flex w-fit items-center gap-2 rounded-lg text-link text-text transition-colors hover:text-accent"
              >
                Get in early
                <Icon name="arrow-right" className="size-4 text-accent" />
              </a>
            </div>
          </div>
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Roadmap Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        <section aria-labelledby="roadmap-title" className="border-t border-border">
          <div className="mx-auto grid w-full max-w-[100rem] gap-12 px-6 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:py-24">
            <div className="flex flex-col gap-5">
              <Eyebrow>What&rsquo;s coming</Eyebrow>
              <SplitHeading
                id="roadmap-title"
                lead="Keep more."
                accent="Then grow more."
                className="text-display-l"
              />
            </div>

            <ol className="flex flex-col self-end">
              {ROADMAP.map((step, index) => (
                <li
                  key={step.phase}
                  className="flex items-center gap-4 border-b border-border py-6 first:border-t"
                >
                  <Badge scale="info" variant="subtle" className="shrink-0">
                    0{index + 1} Ã‚Â· {step.phase}
                  </Badge>
                  <span className="min-w-0 flex-1 text-h3 text-text">
                    {step.title}
                  </span>
                  <Icon name="arrow-right" className="size-5 text-accent" />
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Manifesto Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        {/* Stacked, not side-by-side. Three columns inside the 1.2fr rail this
            section used to share with its heading came out ~200px each, which
            broke every card title across two lines ("It just / knows"). Given the
            full width they hold on one line. */}
        <section aria-labelledby="manifesto-title" className="border-t border-border">
          <div className="mx-auto flex w-full max-w-[100rem] flex-col gap-12 px-6 py-20 lg:py-24">
            <div className="flex flex-col gap-5">
              <Eyebrow>What makes it different</Eyebrow>
              <SplitHeading
                id="manifesto-title"
                lead="A coach,"
                accent="not a spreadsheet."
                className="text-display-l"
              />
            </div>

            <ul className="grid gap-8 sm:grid-cols-3 lg:gap-12">
              {MANIFESTO.map((item) => (
                <li
                  key={item.title}
                  className="flex flex-col gap-4 border-t border-border pt-6"
                >
                  <span className="grid size-9 place-items-center rounded-full border border-accent text-accent">
                    <Icon name={item.icon} className="size-4" />
                  </span>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-h3 text-text">{item.title}</h3>
                    <p className="max-w-sm text-body text-text-muted">
                      {item.copy}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* Ã¢â€â‚¬Ã¢â€â‚¬ Final CTA Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
        <section id="join" className="border-t border-border">
          <div className="mx-auto flex w-full max-w-[100rem] flex-col items-start justify-between gap-10 px-6 py-20 lg:flex-row lg:items-end lg:py-24">
            <div className="flex flex-col gap-5">
              <Eyebrow>Opening soon</Eyebrow>
              <SplitHeading
                lead="Ready to finally"
                accent="get your money?"
                className="text-display-l"
              />
            </div>

            <div className="flex w-full max-w-md flex-col gap-4">
              <p className="text-body-sm text-text-muted">
                Join the waitlist. You&rsquo;ll be among the first in when Spry
                opens.
              </p>
              <WaitlistForm compact />
            </div>
          </div>
        </section>
      </main>

      {/* Ã¢â€â‚¬Ã¢â€â‚¬ Footer Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬Ã¢â€â‚¬ */}
      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-[100rem] flex-col items-start justify-between gap-4 px-6 py-8 sm:flex-row sm:items-center">
          <a href="#top" aria-label="Spry home" className="rounded-lg">
            {/* Deliberately larger than the nav's 26. The footer mark is the
                sign-off, and it has the whole row's width to sit in. */}
            <Logo height={30} />
          </a>
          <p className="text-caption text-text-muted">
            Keep more. Grow more.
          </p>
          <p className="text-caption text-text-faint">Ã‚Â© 2026 Spry</p>
        </div>
      </footer>
    </div>
  )
}
