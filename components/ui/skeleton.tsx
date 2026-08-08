/**
 * Skeleton — loading placeholder.
 *
 *   Shape = line | block | circle | row
 *
 * Marked `aria-hidden` with the live region left to the caller: a skeleton is a
 * visual placeholder, and announcing "loading" once beats announcing a dozen
 * shimmering rectangles. The shimmer respects prefers-reduced-motion via the
 * global rule in globals.css.
 */
import { cn } from "@/lib/utils"

export type SkeletonProps = {
  shape?: "line" | "block" | "circle" | "row"
  className?: string
}

const SHAPE: Record<NonNullable<SkeletonProps["shape"]>, string> = {
  line: "h-3.5 w-full rounded-full",
  block: "h-24 w-full rounded-2xl",
  circle: "size-10 rounded-full",
  row: "h-14 w-full rounded-xl",
}

function Skeleton({ shape = "line", className }: SkeletonProps) {
  return (
    <span
      aria-hidden
      data-slot="skeleton"
      className={cn(
        "block shrink-0 animate-pulse bg-bg-elevated",
        SHAPE[shape],
        className,
      )}
    />
  )
}

export { Skeleton }
