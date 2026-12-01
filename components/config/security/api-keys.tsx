"use client"

// Read-only workspace API keys (specs/008-security-team US3), admins only. A key is shown once, when made.
import { useState, type FormEvent } from "react"
import { KeyRound } from "lucide-react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import { when } from "@/components/config/security/sessions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { errorText, fetchApiKeys, makeApiKey, revokeApiKey, useApi } from "@/lib/config-api"

export function ApiKeysPanel({ wsId }: { wsId: string }) {
  const keys = useApi(() => fetchApiKeys(wsId), [wsId])
  const [name, setName] = useState("")
  const [shown, setShown] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const make = async (e: FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const made = await makeApiKey(wsId, name.trim())
      setShown(made.key)
      setName("")
      keys.reload()
    } catch (err) {
      toast.error("Couldn't make the key", { description: errorText(err) })
    } finally {
      setBusy(false)
    }
  }

  const revoke = async (id: string, label: string) => {
    try {
      await revokeApiKey(wsId, id)
      toast.success(`Revoked ${label}`, { description: "It stopped working right away." })
      keys.reload()
    } catch (err) {
      toast.error("Couldn't revoke it", { description: errorText(err) })
    }
  }

  if (keys.error && !keys.data) return <LoadError message={keys.error} onRetry={keys.reload} />
  if (!keys.data) return <Skeleton className="h-40 w-full rounded-xl" />
  return (
    <section className="space-y-5" aria-label="API keys">
      <p className="text-[13.5px] text-muted-foreground">
        A key lets another tool read this workspace&apos;s campaigns, analytics, mailboxes and leads. It can&apos;t change anything. Send it as
        <code className="mx-1 rounded bg-muted px-1">Authorization: Bearer &lt;key&gt;</code>to <code className="rounded bg-muted px-1">/api/v1/external/…</code>.
      </p>
      {shown && (
        <div role="status" className="space-y-2 rounded-xl border border-data/40 bg-data-soft/40 px-4 py-3">
          <p className="text-[13.5px] font-medium">Copy this key now. It won&apos;t be shown again.</p>
          <code aria-label="New API key" className="block break-all rounded bg-background px-2 py-1.5 text-[13px]">{shown}</code>
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => void navigator.clipboard?.writeText(shown).then(() => toast.success("Copied"))}>Copy</Button>
            <Button size="sm" variant="ghost" onClick={() => setShown(null)}>Done</Button>
          </div>
        </div>
      )}
      <form onSubmit={(e) => void make(e)} className="flex flex-wrap items-end gap-3">
        <div className="space-y-1.5"><Label htmlFor="key-name">Key name</Label>
          <Input id="key-name" required maxLength={80} value={name} placeholder="e.g. Looker reports" onChange={(e) => setName(e.target.value)} /></div>
        <Button type="submit" disabled={busy || !name.trim()}><KeyRound /> Create key</Button>
      </form>
      <ul className="divide-y rounded-xl border" aria-label="Keys">
        {keys.data.length === 0 && <li className="px-4 py-6 text-center text-[13px] text-muted-foreground">No keys yet.</li>}
        {keys.data.map((k) => (
          <li key={k.id} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
            <div>
              <p className="text-[14px] font-medium">{k.name} <code className="ml-1 text-[12.5px] text-muted-foreground">{k.prefix}…</code></p>
              <p className="text-[12.5px] text-muted-foreground">
                Made {when(k.createdAt)}, last used {when(k.lastUsedAt)}{k.revokedAt ? `, revoked ${when(k.revokedAt)}` : ""}
              </p>
            </div>
            {!k.revokedAt && <Button size="sm" variant="ghost" className="text-destructive" onClick={() => void revoke(k.id, k.name)}>Revoke</Button>}
          </li>
        ))}
      </ul>
    </section>
  )
}
