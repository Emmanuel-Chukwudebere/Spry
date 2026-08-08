/**
 * SuggestedPrompt — Figma: `SuggestedPrompt` (COMPONENT)
 *
 * A one-tap conversation starter — an Assist chip with the sparkle glyph. These
 * exist because an empty chat box is the hardest question in the product: a user
 * who doesn't know what to ask asks nothing.
 */
import { Sparkles } from "lucide-react"

import { cn } from "@/lib/utils"

export type SuggestedPromptProps = {
  children: string
  onSelect: (prompt: string) => void
  className?: string
}

function SuggestedPrompt({
  children,
  onSelect,
  className,
}: SuggestedPromptProps) {
  return (
    <button
      type="button"
      data-slot="suggested-prompt"
      onClick={() => onSelect(children)}
      className={cn(
        "inline-flex w-fit shrink-0 items-center gap-1.5 rounded-full",
        "border border-border bg-bg-elevated px-3 py-1.5 text-left text-label text-text",
        "transition-colors hover:bg-surface-3",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        className,
      )}
    >
      <Sparkles className="size-3.5 shrink-0 text-accent" aria-hidden />
      {children}
    </button>
  )
}

export { SuggestedPrompt }
