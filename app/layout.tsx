/**
 * app/layout.tsx — root layout.
 *
 * Loads the two DS typefaces as CSS variables that `app/globals.css` maps onto
 * `--font-sans` / `--font-display`, so every text-style utility resolves to the
 * right family. Weights are pinned to the ones the text styles actually use
 * (Syne 600/700/800, Jakarta 400/500/600/700) rather than the whole variable
 * range — the styles never ask for anything else.
 */
import type { Metadata, Viewport } from "next"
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

const appUrl = process.env.NEXT_PUBLIC_APP_URL || "https://usespry.xyz"

export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#ffffff" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
  ],
  width: "device-width",
  initialScale: 1,
}

export const metadata: Metadata = {
  metadataBase: new URL(appUrl),
  title: {
    default: "Spry — Feel good about money",
    template: "%s | Spry",
  },
  description:
    "Spry is a calmer way to see your money — what's coming in, what's going out, and what's worth keeping. Join the waitlist for early access.",
  keywords: [
    "Spry",
    "Spry app",
    "personal finance",
    "money management",
    "financial clarity",
    "budgeting app",
    "calm finance",
    "money habit",
    "spry waitlist",
  ],
  authors: [{ name: "The Spry Team", url: appUrl }],
  creator: "Spry",
  publisher: "Spry",
  alternates: {
    canonical: "/",
  },
  icons: {
    icon: [
      { url: "/brand/spry-icon-light.svg", media: "(prefers-color-scheme: light)" },
      { url: "/brand/spry-icon-dark.svg", media: "(prefers-color-scheme: dark)" },
    ],
    apple: "/brand/spry-icon-dark.svg",
  },
  openGraph: {
    title: "Spry — Feel good about money",
    description:
      "A simple, thoughtful space to understand your money and make moves that feel like you. Join the waitlist for early access.",
    url: appUrl,
    siteName: "Spry",
    locale: "en_US",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title: "Spry — Feel good about money",
    description:
      "A calmer way to see your money. Join the waitlist for early access.",
    creator: "@spryapp",
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
      "max-video-preview": -1,
      "max-image-preview": "large",
      "max-snippet": -1,
    },
  },
}

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SoftwareApplication",
    name: "Spry",
    applicationCategory: "FinanceApplication",
    operatingSystem: "Web",
    description:
      "A calmer way to understand your money, make confident decisions, and build momentum in everyday life.",
    url: appUrl,
    offers: {
      "@type": "Offer",
      price: "0",
      priceCurrency: "USD",
    },
  }

  return (
    <html
      lang="en"
      className={`${jakarta.variable} ${syne.variable} h-full`}
      // The token layer defines both themes; `suppressHydrationWarning` leaves
      // room for a theme script to set `class="dark"` before paint later.
      suppressHydrationWarning
    >
      <head>
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd) }}
        />
      </head>
      <body className="min-h-full">{children}</body>
    </html>
  )
}
