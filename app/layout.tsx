/**
 * app/layout.tsx — root layout.
 *
 * Loads the two DS typefaces as CSS variables that `app/globals.css` maps onto
 * `--font-sans` / `--font-display`, so every text-style utility resolves to the
 * right family. Weights are pinned to the ones the text styles actually use
 * (Syne 600/700/800, Jakarta 400/500/600/700) rather than the whole variable
 * range — the styles never ask for anything else.
 */
import type { Metadata } from "next"
import { Plus_Jakarta_Sans, Syne } from "next/font/google"

import "./globals.css"

const jakarta = Plus_Jakarta_Sans({
  variable: "--font-jakarta",
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  display: "swap",
})

const syne = Syne({
  variable: "--font-syne",
  subsets: ["latin"],
  weight: ["600", "700", "800"],
  display: "swap",
})

export const metadata: Metadata = {
  title: "Spry — Feel good about money",
  description:
    "Spry is a calmer way to understand your money, make confident decisions, and build momentum in everyday life.",
  icons: { icon: "/brand/spry-icon-light.svg" },
  openGraph: {
    title: "Spry — Feel good about money",
    description:
      "A calmer way to see your money. Join the waitlist for early access.",
    type: "website",
  },
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${syne.variable} h-full`}
      // The token layer defines both themes; `suppressHydrationWarning` leaves
      // room for a theme script to set `class="dark"` before paint later.
      suppressHydrationWarning
    >
      <body className="min-h-full">{children}</body>
    </html>
  )
}
