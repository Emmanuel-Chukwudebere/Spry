/**
 * Icon — the design system's icon layer (Iconsax, via `iconsax-react`).
 *
 * The Figma file draws every glyph from the Iconsax (vuesax) library at two
 * weights, and that is what components must use — NOT a substitute set. The two
 * weights carry meaning:
 *
 *   twotone  the default. Its second tone comes from OPACITY, so the glyph stays
 *            monochrome and inverts cleanly in dark mode.
 *   bulk     the ACTIVE / emphasis weight. The file swaps twotone -> bulk to mark
 *            a control as live: the composer's send glyph, the selected nav tab,
 *            the debt direction arrows. That swap is a real state signal, not
 *            decoration, which is why `weight` is a first-class prop.
 *
 * `ICONS` maps the Figma glyph slug to its `iconsax-react` export, so a component
 * can name the exact glyph the design does:
 *
 *     <Icon name="send-2" weight="bulk" className="size-5" />
 *
 * Colour and size come from CSS (`currentColor` / a `size-*` class), so an icon
 * inherits its context the way the Figma instances do.
 */
"use client"

import * as React from "react"
import {
  Add,
  Mobile,
  EmptyWallet,
  Receipt,
  Airplane,
  Bag2,
  Bank,
  Bill,
  Briefcase,
  Bus,
  Car,
  CardReceive,
  Coffee,
  Cup,
  Electricity,
  Flash,
  Game,
  Gift,
  Health,
  Music,
  Pet,
  Scissor,
  Shop,
  ShoppingCart,
  Tag,
  Teacher,
  Truck,
  Edit2,
  Whatsapp,
  AddCircle,
  ArrowDown,
  ArrowDown2,
  ArrowLeft,
  ArrowRight,
  Calendar,
  Camera,
  Chart,
  ChartCircle,
  CloseCircle,
  Copy,
  DocumentText,
  ExportSquare,
  Gallery,
  Eye,
  Flag,
  Gps,
  Home2,
  Lock,
  Magicpen,
  MessageText,
  Microphone,
  Minus,
  MoneyRecive,
  Pause,
  MoneySend,
  Notification,
  More,
  Play,
  Profile,
  ReceiptItem,
  ReceiveSquare2,
  Refresh,
  SearchNormal,
  Send2,
  ShoppingBag,
  Sms,
  StopCircle,
  TickCircle,
  TickSquare,
  Wallet3,
  WalletAdd,
  Warning2,
  Wifi,
  WifiSquare,
  type Icon as IconsaxIcon,
} from "iconsax-react"

import { cn } from "@/lib/utils"

/**
 * Every glyph the Style Guide actually uses, keyed by its Figma slug.
 * Enumerated from the file rather than guessed — see scripts/dump-component-css.js.
 *
 * Two entries are marked APP-ONLY: they have no Figma counterpart because they
 * serve states the static design has no frame for (a spinner, a page-level
 * dismiss). They stay in the Iconsax set so they can't drift stylistically.
 */
export const ICONS = {
  add: Add,
  "add-circle": AddCircle,
  "arrow-down": ArrowDown,
  // The CHEVRON, distinct from `arrow-down`'s straight shaft-and-head. A select
  // or accordion wants a chevron: an arrow points somewhere, a chevron means
  // "there is more this way", which is what a disclosure control is saying.
  "arrow-down-2": ArrowDown2,
  "arrow-left": ArrowLeft,
  "arrow-right": ArrowRight,
  // The catch-up bell on Home. NOT a nudge delivery point — nudges arrive as coach
  // messages in the thread; the bell is where you go to re-read what you missed.
  notification: Notification,
  calendar: Calendar,
  // The four capture channels the AttachmentTray offers. Added 2026-08-12 with
  // that component; each is present in the Figma twotone set too, so the
  // icon-drift check stays green in both directions.
  camera: Camera,
  gallery: Gallery,
  // Figma's `chart` renders as the CIRCULAR chart, not the bar chart that
  // Iconsax exports under the bare `Chart` name. Checked against the nav frames.
  chart: ChartCircle,
  // The bar-chart glyph, for where a bar chart is actually meant.
  "chart-bars": Chart,
  "close-circle": CloseCircle,
  // Copy-to-clipboard, for the inbound alias in AttachmentTray. A 29-character hex
  // address is never typed by hand on a phone, so Copy is the primary action there.
  copy: Copy,
  "document-text": DocumentText,
  eye: Eye,
  flag: Flag,
  gps: Gps,
  "home-2": Home2,
  lock: Lock,
  magicpen: Magicpen,
  "message-text": MessageText,
  microphone: Microphone,
  minus: Minus,
  "money-recive": MoneyRecive,
  "money-send": MoneySend,
  more: More,
  // Playback PAUSES, it does not stop. `stop-circle` shipped here by mistake and
  // contradicted both the handler (which calls audio.pause()) and the aria-label
  // ("Pause voice note"). Stop implies discarding, which the ✕ already does.
  //
  // The BARE form, not `pause-circle`: it swaps with `play`, which is the bare
  // triangle rather than `play-circle`. A toggle whose two halves have different
  // silhouettes reads as two different controls.
  // ── CATEGORY + SOURCE GLYPHS ──────────────────────────────────────────────
  // Added 2026-08-13. Every row previously wore the SAME category badge and the
  // SAME source glyph, which made the row's most scannable position carry no
  // information. `lib/categories/icons.ts` maps a free-text category name and a
  // `tx_source` onto these; each one is present in the Figma twotone set too, so
  // the icon-drift check stays green in both directions.
  airplane: Airplane,
  "bag-2": Bag2,
  bank: Bank,
  "empty-wallet": EmptyWallet,
  mobile: Mobile,
  // The paper RECEIPT, distinct from `receipt-item`: this one marks a transaction
  // captured from a photo, while `receipt-item` is a fee or charge category.
  receipt: Receipt,
  bill: Bill,
  briefcase: Briefcase,
  bus: Bus,
  car: Car,
  "card-receive": CardReceive,
  coffee: Coffee,
  cup: Cup,
  "edit-2": Edit2,
  electricity: Electricity,
  flash: Flash,
  game: Game,
  gift: Gift,
  health: Health,
  music: Music,
  pet: Pet,
  scissor: Scissor,
  shop: Shop,
  "shopping-cart": ShoppingCart,
  tag: Tag,
  teacher: Teacher,
  truck: Truck,
  whatsapp: Whatsapp,
  pause: Pause,
  play: Play,
  profile: Profile,
  "receipt-item": ReceiptItem,
  "receive-square-2": ReceiveSquare2,
  // APP-ONLY: the in-flight spinner. Figma has no loading frame.
  refresh: Refresh,
  "search-normal": SearchNormal,
  "send-2": Send2,
  // Figma has this as `send-sqaure-2` (a typo in the file). Iconsax ships no
  // `SendSquare`, so this uses ExportSquare — the same arrow-leaving-a-box shape,
  // and the correct visual counterpart to ReceiveSquare2.
  "send-square-2": ExportSquare,
  "shopping-bag": ShoppingBag,
  // Forward-by-email, the fourth capture channel: an envelope, not a paperclip —
  // the user is sending mail TO Spry, not attaching a file to a message.
  sms: Sms,
  "stop-circle": StopCircle,
  "tick-circle": TickCircle,
  "tick-square": TickSquare,
  "wallet-3": Wallet3,
  "wallet-add": WalletAdd,
  "warning-2": Warning2,
  // The bare signal arcs. Figma's OfflineBanner uses wifi-square, but the square
  // frame reads as a device or a settings tile; the arcs are what "connection"
  // means at a glance in a status strip.
  wifi: Wifi,
  "wifi-square": WifiSquare,
} as const satisfies Record<string, IconsaxIcon>

export type IconName = keyof typeof ICONS

/** twotone is the resting weight; bulk marks a control as active. */
export type IconWeight = "twotone" | "bulk"

const WEIGHT_VARIANT = {
  twotone: "TwoTone",
  bulk: "Bulk",
} as const

export type IconProps = Omit<
  React.ComponentProps<IconsaxIcon>,
  "variant" | "color" | "size"
> & {
  name: IconName
  weight?: IconWeight
  /** Size via a class (`size-5`). Only pass `size` for a one-off pixel value. */
  size?: number
  className?: string
}

function Icon({
  name,
  weight = "twotone",
  size,
  className,
  ...props
}: IconProps) {
  const Glyph = ICONS[name]

  return (
    <Glyph
      variant={WEIGHT_VARIANT[weight]}
      // Inherit the parent's text colour, so an icon takes its context's tone
      // exactly as the Figma instances do.
      color="currentColor"
      // `size` would emit width/height attributes that a Tailwind class then has
      // to fight; default to letting the class own it.
      {...(size !== undefined ? { size } : {})}
      className={cn(
        "shrink-0",
        size === undefined && "size-full",
        // Iconsax draws twotone at strokeWidth 1.5 on a 24×24 viewBox. Rendered
        // below ~16px that stroke scales to under a pixel and the glyph goes
        // faint — so hold the stroke at a legible weight instead of letting the
        // viewBox shrink it away. `vector-effect` keeps the width in SCREEN
        // units, independent of the scale factor.
        "[&_path]:[vector-effect:non-scaling-stroke]",
        className,
      )}
      aria-hidden
      focusable={false}
      {...props}
    />
  )
}

export { Icon }
