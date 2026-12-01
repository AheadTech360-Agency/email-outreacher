"use client"

// Outbound webhooks (specs/008-security-team US2), admins only: where to send which events, the signing secret shown
// once (kept encrypted), and each endpoint's recent deliveries.
import { useState, type FormEvent } from "react"
import { Plus } from "lucide-react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import { when } from "@/components/config/security/sessions"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import {
  type Webhook,
  type WebhookEvent,
  addWebhook,
  deleteWebhook,
  editWebhook,
  errorText,
  fetchDeliveries,
  fetchWebhooks,
  rotateWebhook,
  testWebhook,
  useApi,
} from "@/lib/config-api"

const EVENTS: [WebhookEvent, string][] = [
  ["reply", "Reply"],
  ["interested", "Interested"],
  ["bounce", "Bounce"],
  ["unsubscribe", "Unsubscribe"],
  ["out_of_office", "Out of office"],
]

export function WebhooksPanel({ wsId }: { wsId: string }) {
  const hooks = useApi(() => fetchWebhooks(wsId), [wsId])
  const [url, setUrl] = useState("")
  const [events, setEvents] = useState<WebhookEvent[]>(["reply", "unsubscribe"])
  const [secret, setSecret] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const run = async (go: () => Promise<unknown>, done?: string) => {
    setBusy(true)
    try {
      const out = await go()
      if (done) toast.success(done)
      hooks.reload()
      return out
    } catch (e) {
      toast.error("Couldn't change the webhook", { description: errorText(e) })
      return null
    } finally {
      setBusy(false)
    }
  }

  const add = async (e: FormEvent) => {
    e.preventDefault()
    const made = (await run(() => addWebhook(wsId, url.trim(), events))) as (Webhook & { secret: string }) | null
    if (made) {
      setSecret(made.secret)
      setUrl("")
    }
  }

  if (hooks.error && !hooks.data) return <LoadError message={hooks.error} onRetry={hooks.reload} />
  if (!hooks.data) return <Skeleton className="h-40 w-full rounded-xl" />
  return (
    <section className="space-y-5" aria-label="Webhooks">
      <p className="text-[13.5px] text-muted-foreground">
        Coldbrew posts each chosen event to your URL, signed in the <code className="rounded bg-muted px-1">X-Coldbrew-Signature</code> header
        (<code className="rounded bg-muted px-1">t=…,v1=</code> HMAC-SHA256 of <code className="rounded bg-muted px-1">t.body</code> with the secret).
        Failed deliveries are tried again for up to 6 attempts.
      </p>
      {secret && (
        <div role="status" className="space-y-2 rounded-xl border border-data/40 bg-data-soft/40 px-4 py-3">
          <p className="text-[13.5px] font-medium">Copy the signing secret now. It won&apos;t be shown again.</p>
          <code aria-label="Signing secret" className="block break-all rounded bg-background px-2 py-1.5 text-[13px]">{secret}</code>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void navigator.clipboard?.writeText(secret).then(() => toast.success("Copied"))}>Copy</Button>
            <Button size="sm" variant="ghost" onClick={() => setSecret(null)}>Done</Button>
          </div>
        </div>
      )}
      <form onSubmit={(e) => void add(e)} className="space-y-3 rounded-xl border px-4 py-4" aria-label="Add a webhook">
        <div className="space-y-1.5"><Label htmlFor="hook-url">URL</Label>
          <Input id="hook-url" required value={url} placeholder="https://your-crm.example.com/coldbrew" onChange={(e) => setUrl(e.target.value)} /></div>
        <fieldset className="flex flex-wrap gap-4">
          <legend className="mb-1.5 text-[13px] font-medium">Events</legend>
          {EVENTS.map(([v, l]) => (
            <label key={v} className="flex items-center gap-2 text-[13.5px]">
              <Checkbox checked={events.includes(v)} onCheckedChange={(on) => setEvents(on ? [...events, v] : events.filter((x) => x !== v))} aria-label={l} />
              {l}
            </label>
          ))}
        </fieldset>
        <Button type="submit" disabled={busy || !url.trim() || events.length === 0}><Plus /> Add webhook</Button>
      </form>
      <ul className="space-y-3" aria-label="Endpoints">
        {hooks.data.length === 0 && <li className="rounded-xl border px-4 py-6 text-center text-[13px] text-muted-foreground">No webhooks yet.</li>}
        {hooks.data.map((h) => (
          <Endpoint key={h.id} wsId={wsId} hook={h} busy={busy}
            onPause={() => void run(() => editWebhook(wsId, h.id, { status: h.status === "active" ? "paused" : "active" }), h.status === "active" ? "Paused" : "Resumed")}
            onTest={() => void run(() => testWebhook(wsId, h.id), "Test event queued")}
            onRotate={() => void run(() => rotateWebhook(wsId, h.id)).then((r) => r && setSecret((r as { secret: string }).secret))}
            onDelete={() => void run(() => deleteWebhook(wsId, h.id), "Deleted")} />
        ))}
      </ul>
    </section>
  )
}

function Endpoint({ wsId, hook, busy, onPause, onTest, onRotate, onDelete }: {
  wsId: string; hook: Webhook; busy: boolean; onPause: () => void; onTest: () => void; onRotate: () => void; onDelete: () => void
}) {
  const [open, setOpen] = useState(false)
  const deliveries = useApi(() => (open ? fetchDeliveries(wsId, hook.id) : Promise.resolve(null)), [wsId, hook.id, open])
  return (
    <li className="space-y-3 rounded-xl border px-4 py-3" aria-label={hook.url}>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="break-all text-[14px] font-medium">{hook.url}</p>
          <p className="text-[12.5px] text-muted-foreground">
            {hook.status === "paused" ? "Paused. " : ""}{hook.events.join(", ")}
            {hook.lastDelivery ? `. Last: ${hook.lastDelivery.status}${hook.lastDelivery.code ? ` (${hook.lastDelivery.code})` : ""}, ${when(hook.lastDelivery.at)}` : ". Nothing sent yet"}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          <Button size="sm" variant="outline" disabled={busy} onClick={onTest}>Send test</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={onPause}>{hook.status === "active" ? "Pause" : "Resume"}</Button>
          <Button size="sm" variant="outline" disabled={busy} onClick={onRotate}>Rotate secret</Button>
          <Button size="sm" variant="outline" onClick={() => setOpen((v) => !v)} aria-expanded={open}>Deliveries</Button>
          <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={onDelete}>Delete</Button>
        </div>
      </div>
      {open && (
        <table className="w-full text-[13px]" aria-label={`Deliveries to ${hook.url}`}>
          <thead><tr className="border-b text-left text-[12px] text-muted-foreground">
            <th className="py-1.5 font-medium">Event</th><th className="py-1.5 font-medium">Status</th><th className="py-1.5 font-medium">Attempts</th>
            <th className="py-1.5 font-medium">Last answer</th><th className="py-1.5 font-medium">When</th></tr></thead>
          <tbody className="divide-y">
            {!deliveries.data ? (
              <tr><td colSpan={5} className="py-3 text-muted-foreground">Loading…</td></tr>
            ) : deliveries.data.length === 0 ? (
              <tr><td colSpan={5} className="py-3 text-muted-foreground">No deliveries in the last 30 days.</td></tr>
            ) : (
              deliveries.data.map((d) => (
                <tr key={d.id}>
                  <td className="py-1.5">{d.event}</td>
                  <td className="py-1.5">{d.status}</td>
                  <td className="py-1.5 tabular-nums">{d.attempts}</td>
                  <td className="py-1.5 break-words">{d.lastCode ?? d.lastError ?? "–"}</td>
                  <td className="py-1.5">{when(d.createdAt)}</td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      )}
    </li>
  )
}
