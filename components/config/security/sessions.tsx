"use client"

// Where I'm signed in (specs/008-security-team US1): my own sessions only. Signing one out takes effect on its next
// request; "This device" stays signed in.
import { useState } from "react"
import { LogOut } from "lucide-react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { endOtherSessions, endSession, errorText, fetchSessions, useApi } from "@/lib/config-api"

export const when = (iso: string | null) =>
  iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "Never"

export function SessionsPanel({ wsId }: { wsId: string }) {
  const list = useApi(() => fetchSessions(wsId), [wsId])
  const [busy, setBusy] = useState(false)

  const act = async (run: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await run()
      toast.success(done)
      list.reload()
    } catch (e) {
      toast.error("Couldn't sign it out", { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  if (list.error && !list.data) return <LoadError message={list.error} onRetry={list.reload} />
  if (!list.data) return <Skeleton className="h-40 w-full rounded-xl" />
  const others = list.data.filter((s) => !s.current).length
  return (
    <section className="space-y-4" aria-label="Where you're signed in">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13.5px] text-muted-foreground">Signing a session out ends it right away, on its next click.</p>
        <Button variant="outline" disabled={busy || others === 0} onClick={() => void act(() => endOtherSessions(wsId), "Signed out everywhere else")}>
          <LogOut /> Sign out all other sessions
        </Button>
      </div>
      <ul className="divide-y rounded-xl border" aria-label="Sessions">
        {list.data.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div className="min-w-0">
              <p className="text-[14px] font-medium">
                {s.device}
                {s.current && <span className="ml-2 rounded-full bg-pill-positive px-2 py-0.5 text-[12px] text-pill-positive-ink">This device</span>}
              </p>
              <p className="text-[12.5px] text-muted-foreground">
                {s.ip ?? "Unknown IP"}, signed in {when(s.startedAt)}, last used {when(s.lastUsedAt)}
              </p>
            </div>
            {!s.current && (
              <Button size="sm" variant="ghost" disabled={busy} onClick={() => void act(() => endSession(wsId, s.id), `Signed out ${s.device}`)}>
                Sign out
              </Button>
            )}
          </li>
        ))}
      </ul>
    </section>
  )
}
