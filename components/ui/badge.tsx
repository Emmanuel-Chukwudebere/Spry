/**
 * Badge — Figma: `Badge` (COMPONENT_SET, 10 variants)
 *
 *   Scale   = Neutral | Info | Success | Warning | Danger
 *   Variant = Subtle | Solid
 *
 * Per the Figma CSS: `inline-flex`, 4px/10px padding, 999px radius, label
 * `Mobile/Label/Small`, and NO border on any variant. Subtle takes
 * `{scale}/surface` + `{scale}/text`; Solid takes `{scale}/fill` +
 * `{scale}/on-fill`. Neutral is not a Figma status scale, so it maps onto the
 * plain pairs: Subtle `bg-elevated`/`text`, Solid `text`/`bg` (an ink chip).
 *
 * THE status primitive — debt status, txn state, budget health all route here.
 *
 * A badge is NEVER the only signal. Colour and shape mean nothing on their own
 * to a colourblind or screen-reader user, so the badge always carries a text
 * label, and callers should pair it with an icon where the state matters
 * (tick on Settled, warning on Overdue).
 */
import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  [
    "inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-1",
    "text-label-sm whitespace-nowrap",
    "[&>svg]:pointer-events-none [&>svg]:size-3.5",
  ],
  {
    variants: {
      scale: {
        neutral: "",
        info: "",
        success: "",
        warning: "",
        danger: "",
      },
      variant: {
        subtle: "",
        solid: "",
      },
    },
    compoundVariants: [
      // ── Subtle: surface fill + scale text ──
      { variant: "subtle", scale: "neutral", className: "bg-bg-elevated text-text" },
      { variant: "subtle", scale: "info", className: "bg-info-surface text-info-text" },
      {
        variant: "subtle",
        scale: "success",
        className: "bg-success-surface text-success-text",
      },
      {
        variant: "subtle",
        scale: "warning",
        className: "bg-warning-surface text-warning-text",
      },
      {
        variant: "subtle",
        scale: "danger",
        className: "bg-danger-surface text-danger-text",
      },
      // ── Solid: fill + on-fill ──
      // Neutral/Solid is an ink chip: `text` as the fill, `bg` as the label.
      { variant: "solid", scale: "neutral", className: "bg-text text-bg" },
      { variant: "solid", scale: "info", className: "bg-info-fill text-info-on-fill" },
      {
        variant: "solid",
        scale: "success",
        className: "bg-success-fill text-success-on-fill",
      },
      {
        variant: "solid",
        scale: "warning",
        className: "bg-warning-fill text-warning-on-fill",
      },
      {
        variant: "solid",
        scale: "danger",
        className: "bg-danger-fill text-danger-on-fill",
      },
    ],
    defaultVariants: {
      scale: "neutral",
      variant: "subtle",
    },
  },
)

export type BadgeProps = useRender.ComponentProps<"span"> &
  VariantProps<typeof badgeVariants> & {
    /** Small leading status dot — an alternative to a leading icon. */
    dot?: boolean
  }

function Badge({
  className,
  scale = "neutral",
  variant = "subtle",
  dot = false,
  children,
  render,
  ...props
}: BadgeProps) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ scale, variant }), className),
        children: (
          <>
            {dot && (
              <span
                aria-hidden
                className="size-1.5 shrink-0 rounded-full bg-current"
              />
            )}
            {children}
          </>
        ),
      },
      props,
    ),
    render,
    state: { slot: "badge", scale, variant },
  })
}

export { Badge, badgeVariants }
