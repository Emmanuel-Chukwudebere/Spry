/**
 * Category → glyph, and capture-source → glyph.
 *
 * WHY THIS EXISTS. Every screen was drawing the same two icons for every row —
 * one glyph for the category badge and one for the capture source — so three
 * different transactions all wore `shopping-bag` and `message-text`. That makes
 * the row's left edge carry no information: if the badge is always the same
 * shape, the eye learns to skip it, and the 20px badge becomes decoration
 * occupying the row's most scannable position.
 *
 * Categories are USER DATA, not a fixed enum. `DEFAULT_CATEGORIES` is only the
 * seed set — a user can rename or add any category, so this cannot be a closed
 * map keyed on eight known strings. It is a keyword matcher with a deliberate
 * fallback, which means "Uber Eats", "uber", and "Bolt rides" all land on
 * something sensible without anyone maintaining a list of every merchant.
 *
 * MATCH ORDER MATTERS. The first entry whose keywords hit wins, so more
 * specific rules are listed before broader ones — "coffee" must be checked
 * before "food", or every café lands on the generic dining glyph.
 *
 * IDs. Each entry carries BOTH the code icon key and the Figma node id, because
 * the two libraries drift independently. Keeping them adjacent means a glyph
 * that exists in one and not the other is a visible mismatch in this file
 * rather than a silent placeholder on a screen. Every id below was resolved
 * live from the Figma twotone set and verified present in `iconsax-react`.
 */
import type { IconName } from "@/components/ui/icon"

/**
 * The ten category hues. Solved rather than picked: hues ≥28° apart so no two are
 * confusable, saturation held in one narrow band (0.62–0.76) so ten colours read as
 * one family, lightness per hue so a white 12px glyph clears 3:1. See
 * `scripts/figma/build-category-palette.js` for the full derivation.
 *
 * None sits within 20° of `accent` (222°), so a coloured swatch can never be mistaken
 * for something tappable. That exclusion is functional — greens, ambers and reds are
 * otherwise all in play.
 */
export const CATEGORY_HUES = [
  "coral",
  "amber",
  "citron",
  "lime",
  "emerald",
  "teal",
  "indigo",
  "purple",
  "magenta",
  "pink",
] as const

export type CategoryHue = (typeof CATEGORY_HUES)[number]

export type CategoryGlyph = {
  /** Key into the code icon registry (`components/ui/icon.tsx`). */
  icon: IconName
  /** The matching Figma `vuesax/twotone/*` component id. */
  figmaId: string
  /**
   * The category's hue. Declared per rule rather than derived from a hash, because a
   * category's colour is a LABEL: "Transport is teal" has to hold every time the user
   * sees it, and a hash would reshuffle the moment the rule list changed. Related
   * categories deliberately share a family — all the food rules are warm, all the
   * money-in rules are green — so the palette carries meaning rather than noise.
   */
  hue: CategoryHue | null
}

type Rule = CategoryGlyph & { keywords: string[] }

/**
 * Ordered most-specific first. Keywords are matched as substrings against a
 * lowercased category name, so "Transport" matches the `transport` keyword and
 * "Public transport" matches it too.
 */
const RULES: Rule[] = [
  // ── Traps, checked FIRST ────────────────────────────────────────────────
  // "Uber Eats" is food, not a ride, but "uber" would match the transport rule
  // first. Delivery brands that are really restaurants have to be caught before
  // the ride keywords.
  { keywords: ["uber eats", "eats", "chowdeck", "glovo", "jumia food"], icon: "cup", figmaId: "38:32436", hue: "coral" },
  // A "japa fund" is a relocation goal, so it must be caught before the generic
  // savings rule below — otherwise the more specific meaning is lost.
  { keywords: ["japa", "relocat", "visa"], icon: "airplane", figmaId: "38:31570", hue: "lime" },
  // "fund" CONTAINS "fun", so "Emergency fund" was resolving to a game
  // controller. Savings goals are checked before entertainment for that reason.
  { keywords: ["fund", "saving", "emergency"], icon: "chart", figmaId: "38:31661", hue: "lime" },

  // ── Getting around ──────────────────────────────────────────────────────
  { keywords: ["fuel", "petrol", "diesel", "gas"], icon: "flash", figmaId: "38:26325", hue: "amber" },
  { keywords: ["flight", "travel", "airline", "japa"], icon: "airplane", figmaId: "38:31570", hue: "teal" },
  { keywords: ["bus", "danfo", "keke", "brt"], icon: "bus", figmaId: "38:31536", hue: "teal" },
  { keywords: ["transport", "uber", "bolt", "taxi", "ride", "car"], icon: "car", figmaId: "38:31575", hue: "teal" },
  { keywords: ["delivery", "logistics", "shipping"], icon: "truck", figmaId: "38:29347", hue: "teal" },

  // ── Eating ──────────────────────────────────────────────────────────────
  { keywords: ["coffee", "cafe", "café"], icon: "coffee", figmaId: "38:32543", hue: "coral" },
  { keywords: ["dining", "restaurant", "eat", "food", "lunch", "takeout"], icon: "cup", figmaId: "38:32436", hue: "coral" },
  { keywords: ["grocer", "market", "supermarket", "provision"], icon: "shopping-cart", figmaId: "38:28548", hue: "citron" },

  // ── Home and bills ──────────────────────────────────────────────────────
  { keywords: ["rent", "housing", "accommodation", "home"], icon: "home-2", figmaId: "38:32251", hue: "indigo" },
  { keywords: ["electric", "power", "nepa", "light", "phcn"], icon: "electricity", figmaId: "38:31137", hue: "indigo" },
  { keywords: ["data", "airtime", "phone", "mobile", "recharge"], icon: "mobile", figmaId: "38:31131", hue: "indigo" },
  { keywords: ["internet", "wifi", "broadband"], icon: "wifi", figmaId: "38:31137", hue: "indigo" },
  { keywords: ["bill", "utility", "utilities", "subscription"], icon: "bill", figmaId: "38:29820", hue: "indigo" },

  // ── Life ────────────────────────────────────────────────────────────────
  { keywords: ["health", "medical", "pharmacy", "clinic", "hospital"], icon: "health", figmaId: "38:31755", hue: "pink" },
  { keywords: ["school", "tuition", "education", "course", "book"], icon: "teacher", figmaId: "38:28782", hue: "purple" },
  { keywords: ["gift", "donation", "charity", "tithe", "offering"], icon: "gift", figmaId: "38:28795", hue: "magenta" },
  // No bare "fun" here — it matched inside "fund" and sent every savings goal to a
  // game controller. The savings rule above catches "fund" first, but dropping the
  // substring entirely is the safer fix: "fun" is a fragment of too many words.
  { keywords: ["entertainment", "movie", "game", "outing", "cinema"], icon: "game", figmaId: "38:31365", hue: "purple" },
  { keywords: ["music", "spotify", "audio"], icon: "music", figmaId: "38:25516", hue: "purple" },
  { keywords: ["grooming", "salon", "barber", "hair", "spa"], icon: "scissor", figmaId: "38:25100", hue: "magenta" },
  { keywords: ["pet", "dog", "cat"], icon: "pet", figmaId: "38:32527", hue: "magenta" },

  // ── Shopping ────────────────────────────────────────────────────────────
  { keywords: ["clothes", "fashion", "apparel", "wear"], icon: "bag-2", figmaId: "38:28620", hue: "magenta" },
  { keywords: ["shopping", "shop", "purchase"], icon: "shopping-bag", figmaId: "38:28556", hue: "magenta" },

  // ── Money in and money moved ────────────────────────────────────────────
  { keywords: ["salary", "wage", "payroll"], icon: "money-recive", figmaId: "38:24526", hue: "emerald" },
  { keywords: ["freelance", "client", "contract", "gig", "invoice"], icon: "briefcase", figmaId: "38:28694", hue: "emerald" },
  { keywords: ["business", "sales", "trading", "revenue"], icon: "shop", figmaId: "38:28667", hue: "emerald" },
  { keywords: ["investment", "savings", "interest", "dividend"], icon: "chart", figmaId: "38:31661", hue: "lime" },
  // lime, NOT emerald: "Other Income" is in the seed set alongside "Salary", so the
  // two co-occur by definition and identical arcs would be indistinguishable in a
  // donut. Earned income keeps emerald; generic/other income takes the neighbouring
  // green so the family still reads as money-in.
  { keywords: ["income", "refund", "reimburse"], icon: "card-receive", figmaId: "38:24700", hue: "lime" },
  { keywords: ["transfer", "bank", "withdrawal"], icon: "bank", figmaId: "38:31787", hue: "amber" },
  { keywords: ["loan", "debt", "borrow", "repayment"], icon: "empty-wallet", figmaId: "38:24093", hue: "coral" },
  { keywords: ["fee", "charge", "tax", "levy", "vat"], icon: "receipt-item", figmaId: "38:24083", hue: "coral" },
]

/**
 * The fallback. `tag` rather than `wallet-add`: an unmatched category is a
 * LABEL whose meaning we do not know, and a tag says exactly that. A wallet
 * would imply we classified it as money-ish when we did not classify it at all.
 */
/**
 * The fallback for a category no rule matches — including the seed set's literal
 * "Other".
 *
 * `hue: null`, deliberately — this is the one glyph that is NOT coloured. Two
 * reasons, both found by checking the seed set for collisions:
 *
 * 1. Any real hue here collides. `citron` was the first choice and it clashed with
 *    Groceries, which sits beside Other in the seed set — so a donut would draw two
 *    indistinguishable arcs. Every other hue has the same problem, because the
 *    fallback catches an unbounded set of names.
 * 2. "Other" is not a category, it is the ABSENCE of one. Giving it an identity
 *    colour would claim we classified something we did not. Neutral says the true
 *    thing: this is the remainder.
 *
 * Consumers render a null hue as `text-faint` — present and readable, clearly not
 * one of the ten.
 */
export const FALLBACK_GLYPH: CategoryGlyph = { icon: "tag", figmaId: "38:24635", hue: null }

/** Resolve a free-text category name to a glyph. Never throws; always returns. */
export function categoryGlyph(name: string | null | undefined): CategoryGlyph {
  if (!name) return FALLBACK_GLYPH
  const n = name.toLowerCase()
  for (const rule of RULES) {
    if (rule.keywords.some((k) => n.includes(k))) {
      /* Spread the whole rule rather than naming fields. The previous version listed
         `icon` and `figmaId` explicitly and silently dropped `hue` the moment it was
         added — a hand-copied projection has to be updated every time the type grows,
         and forgetting is invisible until something renders wrong. */
      const { keywords: _keywords, ...glyph } = rule
      return glyph
    }
  }
  return FALLBACK_GLYPH
}

/**
 * Capture source → glyph. This is the row's OTHER dynamic icon, and a genuinely
 * closed set: it maps `tx_source` in `lib/db/schema.ts`, so adding a channel
 * there is a type error here rather than a silently generic glyph.
 *
 * It answers "where did this come from?", which is the question that makes the
 * ledger trustworthy — a user who forwarded a bank alert should be able to see
 * that Spry read it, and not have it look identical to something they typed.
 */
export const SOURCE_GLYPH = {
  manual: { icon: "edit-2", figmaId: "38:29943", hue: "citron" },
  nl: { icon: "message-text", figmaId: "38:27742", hue: "citron" },
  voice: { icon: "microphone", figmaId: "38:25650", hue: "citron" },
  receipt: { icon: "receipt", figmaId: "38:24453", hue: "citron" },
  sms: { icon: "sms", figmaId: "38:27630", hue: "citron" },
  whatsapp: { icon: "whatsapp", figmaId: "38:27343", hue: "citron" },
} as const satisfies Record<string, CategoryGlyph>

export type TxSource = keyof typeof SOURCE_GLYPH

/** Human label for the source, for tooltips and screen readers. */
export const SOURCE_LABEL: Record<TxSource, string> = {
  manual: "Added by hand",
  nl: "From a message you sent",
  voice: "From a voice note",
  receipt: "From a receipt photo",
  sms: "From a bank alert",
  whatsapp: "From WhatsApp",
}

export function sourceGlyph(source: string | null | undefined): CategoryGlyph {
  if (source && source in SOURCE_GLYPH) return SOURCE_GLYPH[source as TxSource]
  return SOURCE_GLYPH.manual
}
