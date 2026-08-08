/**
 * Avatar — Figma: `Avatar` (COMPONENT_SET, 9 variants)
 *
 *   Type = Initials | Icon | Image
 *   Size = Small | Medium | Large
 *
 * Falls back Image → Initials → Icon, so a broken or missing image never leaves
 * an empty circle. The Coach avatar is the one place this goes `accent` blue
 * with the sparkle glyph — see components/chat/coach-avatar.tsx.
 */
"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { Icon } from "@/components/ui/icon"

const SIZE: Record<"sm" | "md" | "lg", string> = {
  sm: "size-8 text-label-sm",
  md: "size-10 text-label",
  lg: "size-14 text-label-lg",
}

export type AvatarProps = {
  size?: "sm" | "md" | "lg"
  /** Image URL. Falls back to initials, then the person glyph. */
  src?: string
  /** Alt text for the image / accessible name for the fallback. */
  name?: string
  /** Explicit initials. Derived from `name` when omitted. */
  initials?: string
  /** Near-black Ink circle (the settings/profile pattern) vs neutral. */
  tone?: "neutral" | "ink" | "accent"
  className?: string
}

/** First letters of the first two words — "Ada Lovelace" → "AL". */
function deriveInitials(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("")
}

function Avatar({
  size = "md",
  src,
  name,
  initials,
  tone = "neutral",
  className,
}: AvatarProps) {
  const [failed, setFailed] = React.useState(false)
  const resolved = initials ?? (name ? deriveInitials(name) : "")
  const showImage = Boolean(src) && !failed

  return (
    <span
      data-slot="avatar"
      className={cn(
        "grid shrink-0 place-items-center overflow-hidden rounded-full",
        SIZE[size],
        tone === "ink" && "bg-ink text-on-ink",
        tone === "accent" && "bg-accent text-on-accent",
        tone === "neutral" && "bg-bg-elevated text-text",
        className,
      )}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element -- avatar URLs are
        // arbitrary remote hosts; next/image would need every one allow-listed.
        <img
          src={src}
          alt={name ?? ""}
          onError={() => setFailed(true)}
          className="size-full object-cover"
        />
      ) : resolved ? (
        <span aria-hidden className="font-semibold">
          {resolved}
        </span>
      ) : (
        <Icon name="profile" className="size-1/2" />
      )}
      {!showImage && name && <span className="sr-only">{name}</span>}
    </span>
  )
}

export { Avatar }
