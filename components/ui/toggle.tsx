/**
 * Toggle / Switch — Figma: `Toggle` (COMPONENT_SET, 3 variants)
 *
 *   State = On | Off | Disabled
 *
 * Per the Figma CSS: 52×28 track, radius 14, 2px padding, with a 24×24 thumb at
 * radius 12 filled `neutral/white`. Track is `accent` when on and `border` when
 * off; Disabled is `opacity: 0.5` over the Off track.
 *
 * The thumb binds to `--thumb` (which resolves to `on-accent`) rather than a
 * literal white, so it stays legible against the filled track in either theme.
 *
 * Applies a setting immediately. If the change needs confirming, use a Checkbox
 * in a form instead.
 */
"use client"

import { Switch } from "@base-ui/react/switch"

import { cn } from "@/lib/utils"

export type ToggleProps = Switch.Root.Props & {
  /** Visible label rendered beside the switch. */
  label?: string
}

function Toggle({ className, label, id, ...props }: ToggleProps) {
  const control = (
    <Switch.Root
      data-slot="toggle"
      id={id}
      className={cn(
        // 52×28 with 2px padding → the 24px thumb sits flush inside.
        "relative inline-flex h-7 w-[3.25rem] shrink-0 cursor-pointer items-center",
        "rounded-[0.875rem] border border-transparent bg-border p-0.5",
        "transition-colors duration-150 data-checked:bg-accent",
        "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus-ring",
        "disabled:cursor-not-allowed disabled:opacity-50",
        className,
      )}
      {...props}
    >
      <Switch.Thumb
        className={cn(
          "pointer-events-none block size-6 rounded-xl bg-thumb shadow-sm",
          "transition-transform duration-150 data-checked:translate-x-6",
        )}
      />
    </Switch.Root>
  )

  if (!label) return control

  return (
    <div className="flex items-center gap-3">
      {control}
      <label htmlFor={id} className="text-body text-text">
        {label}
      </label>
    </div>
  )
}

export { Toggle }
