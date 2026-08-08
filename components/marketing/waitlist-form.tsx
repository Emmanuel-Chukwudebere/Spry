/**
 * WaitlistForm — the coming-soon signup, wired to POST /api/waitlist (Resend).
 *
 * Built from DS primitives (Input, Button) rather than bespoke CSS, so it inherits
 * the token layer and the one focus treatment.
 *
 * States: idle → submitting → success | error. Notes on the choices:
 *   • Validation runs client-side for instant feedback but the server validates
 *     again — the client check is a courtesy, not a gate.
 *   • An already-subscribed address gets the success state, not an error. Telling
 *     someone "you already signed up" is a worse outcome than a duplicate.
 *   • Errors are announced (role="alert") and the field keeps its value, so a
 *     network blip doesn't cost the user their typing.
 */
"use client"

import * as React from "react"

import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import { Icon } from "@/components/ui/icon"
import { Input } from "@/components/ui/input"

type Status = "idle" | "submitting" | "success" | "error"

export type WaitlistFormProps = {
  /** Compact layout for the footer CTA. */
  compact?: boolean
  className?: string
}

/** Mirrors the client-side rule in lib/waitlist/service.ts. */
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/

function WaitlistForm({ compact = false, className }: WaitlistFormProps) {
  const [email, setEmail] = React.useState("")
  const [status, setStatus] = React.useState<Status>("idle")
  const [message, setMessage] = React.useState("")
  /**
   * From the 200 body. The success state must not promise an email that was not
   * sent: a repeat signup is deliberately NOT re-mailed (see lib/waitlist/
   * service.ts), so "check your inbox" would send the user hunting for nothing.
   */
  const [alreadySubscribed, setAlreadySubscribed] = React.useState(false)

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (status === "submitting") return

    const trimmed = email.trim()
    if (!EMAIL_RE.test(trimmed)) {
      setStatus("error")
      setMessage("That email doesn't look right — mind checking it?")
      return
    }

    setStatus("submitting")
    setMessage("")

    try {
      const response = await fetch("/api/waitlist", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ email: trimmed }),
      })

      if (response.ok) {
        const body = (await response.json().catch(() => ({}))) as {
          alreadySubscribed?: boolean
        }
        setAlreadySubscribed(Boolean(body.alreadySubscribed))
        setStatus("success")
        return
      }

      // The server's copy is written for users; prefer it over anything local.
      const body = (await response.json().catch(() => ({}))) as {
        message?: string
      }
      setStatus("error")
      setMessage(body.message ?? "That didn't go through — mind trying again?")
    } catch {
      setStatus("error")
      setMessage("Couldn't reach Spry just now. Check your connection and retry.")
    }
  }

  if (status === "success") {
    return (
      <div
        role="status"
        className={cn(
          "flex w-full max-w-md items-center gap-3 rounded-2xl border border-success-border bg-success-surface p-4",
          className,
        )}
      >
        <span className="grid size-8 shrink-0 place-items-center rounded-full bg-success-fill text-success-on-fill">
          <Icon name="tick-circle" weight="bulk" className="size-4" />
        </span>
        <div className="flex flex-col">
          <span className="text-label text-text">You&rsquo;re on the list.</span>
          <span className="text-caption text-text-muted">
            {alreadySubscribed
              ? "You were already in — nothing more to do."
              : "Check your inbox: Spry just introduced itself."}
          </span>
        </div>
      </div>
    )
  }

  const submitting = status === "submitting"

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className={cn("w-full max-w-md", className)}
    >
      <div
        className={cn(
          "flex gap-2",
          // Below `sm` the field and button stack, so neither gets squeezed
          // under a thumb on a narrow phone.
          compact ? "flex-col sm:flex-row" : "flex-col sm:flex-row",
        )}
      >
        <Input
          type="email"
          name="email"
          autoComplete="email"
          label={compact ? undefined : "Email address"}
          placeholder="you@example.com"
          value={email}
          onChange={(event) => {
            setEmail(event.target.value)
            if (status === "error") setStatus("idle")
          }}
          error={status === "error"}
          disabled={submitting}
          className="flex-1"
        />

        <Button
          type="submit"
          variant="primary"
          size="md"
          disabled={submitting}
          // Align with the field, not its label, when the label is present.
          className={cn("shrink-0", !compact && "sm:mt-[1.625rem]")}
        >
          {submitting ? (
            <>
              <Icon
                name="refresh"
                className="size-[1.125rem] motion-safe:animate-spin"
              />
              Joining
            </>
          ) : (
            <>
              Join the waitlist
              <Icon name="arrow-right" className="size-[1.125rem]" />
            </>
          )}
        </Button>
      </div>

      {status === "error" && message && (
        <p role="alert" className="mt-2 text-caption text-danger-text">
          {message}
        </p>
      )}
    </form>
  )
}

export { WaitlistForm }
