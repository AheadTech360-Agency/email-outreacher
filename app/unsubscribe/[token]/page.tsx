"use client"

// The page an email's unsubscribe link opens (specs/002-sending-rules US3). Opening it changes nothing: corporate mail
// filters open every link in an email, so unsubscribing waits for the button. No sign-in, and nothing about the lead,
// the campaign or the sender is shown.
import { useState } from "react"
import { useParams } from "next/navigation"
import { Button } from "@/components/ui/button"

type State = "ask" | "busy" | "done" | "invalid" | "error"

export default function UnsubscribePage() {
  const { token } = useParams<{ token: string }>()
  const [state, setState] = useState<State>("ask")

  const unsubscribe = async () => {
    setState("busy")
    try {
      const res = await fetch(`/unsubscribe/${encodeURIComponent(token)}/one-click`, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded" },
        body: "List-Unsubscribe=One-Click",
      })
      setState(res.ok ? "done" : res.status === 404 ? "invalid" : "error")
    } catch {
      setState("error")
    }
  }

  return (
    <main className="flex min-h-svh items-center justify-center bg-background px-4">
      <section className="w-full max-w-md space-y-4 rounded-xl border bg-card p-6 text-center md:p-8">
        {state === "done" ? (
          <>
            <h1 className="text-[20px] font-semibold">You&apos;re unsubscribed</h1>
            <p className="text-[14px] text-muted-foreground">You won&apos;t get more emails from us.</p>
          </>
        ) : state === "invalid" ? (
          <>
            <h1 className="text-[20px] font-semibold">This link isn&apos;t valid</h1>
            <p className="text-[14px] text-muted-foreground">Reply to the email with &ldquo;unsubscribe&rdquo; and we&apos;ll stop emailing you.</p>
          </>
        ) : (
          <>
            <h1 className="text-[20px] font-semibold">Unsubscribe from these emails?</h1>
            <p className="text-[14px] text-muted-foreground">We won&apos;t email you again.</p>
            {state === "error" && (
              <p role="alert" className="text-[13px] text-negative">
                That didn&apos;t go through. Try again in a moment.
              </p>
            )}
            <Button className="w-full" onClick={() => void unsubscribe()} disabled={state === "busy"}>
              {state === "busy" ? "Unsubscribing…" : "Unsubscribe"}
            </Button>
          </>
        )}
      </section>
    </main>
  )
}
