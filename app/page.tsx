/**
 * app/page.tsx — the Spry coming-soon page.
 *
 * Rebuilt on the design system: every colour is a semantic token, every size is
 * a text style, and the hero mock is composed from the real product components
 * (see components/marketing/product-preview.tsx) so it can't drift from what
 * ships. The waitlist form posts to /api/waitlist, which adds the contact to
 * Resend and sends a confirmation.
 *
 * Content preserved from the v0 draft; the visual language is the DS.
 */
import {
  ArrowUpRight,
  ChevronRight,
  Minus,
  MoveUpRight,
  Sparkles,
} from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { Divider } from "@/components/ui/divider"
import { Logo } from "@/components/ui/logo"
import { ProductPreview } from "@/components/marketing/product-preview"
import { WaitlistForm } from "@/components/marketing/waitlist-form"

const FEATURES = [
  {
    label: "Your money, clearer",
    copy: "A calmer view of what is coming in, going out, and worth keeping.",
  },
  {
    label: "Small steps, visible",
    copy: "Gentle nudges turn good intentions into habits that actually stick.",
  },
  {
    label: "Built around real life",
    copy: "Spry adapts to your rhythms instead of asking you to become a spreadsheet.",
  },
]

const AUDIENCE = [
  {
    eyebrow: "For the starting line",
    title: "Build a money habit that feels like yours.",
    copy: "A welcoming first step into financial confidence — without requiring a perfect budget or a perfect month.",
  },
  {
    eyebrow: "For the next chapter",
    title: "Make room for what matters next.",
    copy: "Moving, saving, or simply feeling less anxious: Spry turns the future into something you can approach.",
  },
  {
    eyebrow: "For everyday life",
    title: "A better relationship with money.",
    copy: "Designed around clarity, context, and momentum — not guilt, noise, or financial performance.",
  },
]

const ROADMAP = [
  { phase: "Now", title: "A calmer way to see your money" },
  { phase: "Next", title: "Personal guidance for everyday decisions" },
  { phase: "Further", title: "A financial operating system for real life" },
]

const MANIFESTO = [
  {
    icon: <Sparkles />,
    title: "Know where you stand",
    copy: "The whole picture in focus, without burying you in charts, categories, or jargon.",
  },
  {
    icon: <MoveUpRight />,
    title: "Move with intention",
    copy: "See the next good decision before it becomes an urgent one, with guidance that meets the moment.",
  },
  {
    icon: <Minus />,
    title: "Keep your own pace",
    copy: "No shame, no streaks, no performance theatre. A quieter way to build momentum.",
  },
]

/** Small-caps label with the accent dot — sits above every section heading. */
function Eyebrow({ children }: { children: string }) {
  return (
    <p className="flex items-center gap-2 text-overline text-accent">
      <span aria-hidden className="size-1.5 rounded-full bg-accent" />
      {children}
    </p>
  )
}

export default function Home() {
  return (
    <div className="flex min-h-full flex-col bg-bg">
      {/* ── Nav ───────────────────────────────────────────────────────────── */}
      <nav className="mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-6">
        <a href="#top" aria-label="Spry home" className="rounded-lg">
          <Logo height={34} />
        </a>
        <a
          href="#why-spry"
          className="flex items-center gap-1 rounded-lg text-label text-text-muted transition-colors hover:text-text"
        >
          Why Spry
          <ChevronRight className="size-4" aria-hidden />
        </a>
      </nav>

      <main id="top" className="flex-1">
        {/* ── Hero ────────────────────────────────────────────────────────── */}
        <section className="mx-auto grid w-full max-w-6xl items-center gap-12 px-6 pb-20 pt-8 lg:grid-cols-2 lg:gap-8 lg:pb-28">
          <div className="flex flex-col items-start gap-6">
            <Eyebrow>A better way to money</Eyebrow>

            <h1 className="text-display-2xl text-text">
              Feel good
              <br />
              <span className="text-accent">about money.</span>
            </h1>

            <p className="max-w-md text-body-lg text-text-muted">
              Spry makes personal finance feel less like a chore and more like a
              small, daily win.
            </p>

            <WaitlistForm />

            <p className="text-caption text-text-faint">
              No spam. Just a note when Spry is ready.
            </p>
          </div>

          <ProductPreview className="min-h-[28rem]" />
        </section>

        {/* ── Signal ──────────────────────────────────────────────────────── */}
        <section aria-label="The Spry promise" className="border-y border-border">
          <div className="mx-auto grid w-full max-w-6xl items-center gap-8 px-6 py-16 lg:grid-cols-[1.2fr_0.8fr_1fr] lg:py-20">
            <p className="text-h1 text-text">
              Money is personal.
              <br />
              <span className="text-accent">It should feel that way.</span>
            </p>
            <Divider className="hidden lg:block" />
            <p className="max-w-xs text-body-sm text-text-muted">
              A simple, thoughtful space to understand your money and make moves
              that feel like you.
            </p>
          </div>
        </section>

        {/* ── Features ────────────────────────────────────────────────────── */}
        <section
          id="why-spry"
          className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[1fr_1.3fr] lg:gap-20 lg:py-28"
        >
          <div className="flex flex-col gap-5">
            <Eyebrow>The Spry approach</Eyebrow>
            <h2 className="text-display-l text-text">
              Less noise.
              <br />
              <span className="text-accent">More knowing.</span>
            </h2>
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

        {/* ── Audience ────────────────────────────────────────────────────── */}
        <section aria-labelledby="audience-title" className="border-t border-border">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:py-28">
            <div className="flex flex-col gap-5">
              <Eyebrow>Designed for real life</Eyebrow>
              <h2 id="audience-title" className="text-display-l text-text">
                Money is not
                <br />
                <span className="text-accent">one-size-fits-all.</span>
              </h2>
            </div>

            <div className="grid gap-4 sm:grid-cols-3">
              {AUDIENCE.map((card) => (
                <Card
                  key={card.eyebrow}
                  variant="elevated"
                  className="justify-between gap-8"
                >
                  <p className="text-overline text-accent">{card.eyebrow}</p>
                  <div className="flex flex-col gap-3">
                    <h3 className="text-h3 text-text">{card.title}</h3>
                    <p className="text-body-sm text-text-muted">{card.copy}</p>
                  </div>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* ── Opportunity ─────────────────────────────────────────────────── */}
        <section aria-labelledby="traction-title" className="border-t border-border">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-2 lg:gap-24 lg:py-28">
            <div className="flex flex-col gap-5">
              <Eyebrow>The opportunity</Eyebrow>
              <h2 id="traction-title" className="text-display-l text-text">
                A calmer category
                <br />
                <span className="text-accent">is waiting.</span>
              </h2>
            </div>

            <div className="flex max-w-lg flex-col gap-5 self-end">
              <p className="text-body-lg text-text-muted">
                Millions of people want to feel better about money, but the tools
                around them still speak in spreadsheets, alerts, and abstract
                numbers.
              </p>
              <p className="text-body-lg text-text-muted">
                Spry is building the layer between financial data and human
                confidence: a product that helps people understand, decide, and
                keep moving.
              </p>
              <a
                href="#join"
                className="inline-flex w-fit items-center gap-2 rounded-lg text-link text-text transition-colors hover:text-accent"
              >
                Join the early community
                <ArrowUpRight className="size-4 text-accent" aria-hidden />
              </a>
            </div>
          </div>
        </section>

        {/* ── Roadmap ─────────────────────────────────────────────────────── */}
        <section aria-labelledby="roadmap-title" className="border-t border-border">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:py-24">
            <div className="flex flex-col gap-5">
              <Eyebrow>The road ahead</Eyebrow>
              <h2 id="roadmap-title" className="text-display-l text-text">
                From clarity
                <br />
                <span className="text-accent">to momentum.</span>
              </h2>
            </div>

            <ol className="flex flex-col self-end">
              {ROADMAP.map((step, index) => (
                <li
                  key={step.phase}
                  className="flex items-center gap-4 border-b border-border py-6 first:border-t"
                >
                  <Badge scale="info" variant="subtle" className="shrink-0">
                    0{index + 1} · {step.phase}
                  </Badge>
                  <span className="min-w-0 flex-1 text-h3 text-text">
                    {step.title}
                  </span>
                  <ArrowUpRight className="size-5 shrink-0 text-accent" aria-hidden />
                </li>
              ))}
            </ol>
          </div>
        </section>

        {/* ── Manifesto ───────────────────────────────────────────────────── */}
        <section aria-labelledby="manifesto-title" className="border-t border-border">
          <div className="mx-auto grid w-full max-w-6xl gap-12 px-6 py-20 lg:grid-cols-[0.8fr_1.2fr] lg:gap-20 lg:py-24">
            <div className="flex flex-col gap-5">
              <Eyebrow>Made for the in-between</Eyebrow>
              <h2 id="manifesto-title" className="text-display-l text-text">
                A little more
                <br />
                <span className="text-accent">room to breathe.</span>
              </h2>
            </div>

            <ul className="grid gap-8 self-end sm:grid-cols-3">
              {MANIFESTO.map((item) => (
                <li
                  key={item.title}
                  className="flex flex-col gap-4 border-t border-border pt-6"
                >
                  <span
                    aria-hidden
                    className="grid size-9 place-items-center rounded-full border border-accent text-accent [&_svg]:size-4"
                  >
                    {item.icon}
                  </span>
                  <div className="flex flex-col gap-2">
                    <h3 className="text-h3 text-text">{item.title}</h3>
                    <p className="text-body-sm text-text-muted">{item.copy}</p>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </section>

        {/* ── Final CTA ───────────────────────────────────────────────────── */}
        <section id="join" className="border-t border-border">
          <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-10 px-6 py-20 lg:flex-row lg:items-end lg:py-24">
            <div className="flex flex-col gap-5">
              <Eyebrow>Coming soon</Eyebrow>
              <h2 className="text-display-l text-text">
                Make your money
                <br />
                <span className="text-accent">feel lighter.</span>
              </h2>
            </div>

            <div className="flex w-full max-w-md flex-col gap-4">
              <p className="text-body-sm text-text-muted">
                Be first to know when Spry is ready.
              </p>
              <WaitlistForm compact />
            </div>
          </div>
        </section>
      </main>

      {/* ── Footer ────────────────────────────────────────────────────────── */}
      <footer className="border-t border-border">
        <div className="mx-auto flex w-full max-w-6xl flex-col items-start justify-between gap-4 px-6 py-8 sm:flex-row sm:items-center">
          <a href="#top" aria-label="Spry home" className="rounded-lg">
            <Logo height={28} />
          </a>
          <p className="text-caption text-text-muted">
            Thoughtful tools for real life.
          </p>
          <p className="text-caption text-text-faint">© 2026 Spry</p>
        </div>
      </footer>
    </div>
  )
}
