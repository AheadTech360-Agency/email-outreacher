"use client"

// The sending dashboard's Lists (specs/002-sending-rules US2): the bounce list (addresses that bounced for good) and the
// blacklist, which is Coldbrew's do-not-contact list (one list for every workspace; also on Coldbrew's Settings page).
import { useState, type FormEvent } from "react"
import { Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import {
  type BlacklistEntry,
  type BounceEntry,
  type ListRef,
  addBounce,
  addToBlacklist,
  errorText,
  fetchBlacklist,
  fetchBounces,
  removeBounce,
  removeFromBlacklist,
  useApi,
} from "@/lib/config-api"

const BOUNCE_SOURCE: Record<BounceEntry["source"], string> = {
  send_refused: "Campaign bounce",
  delivery_notice: "Delivery failure notice",
  manual: "Added by hand",
}
const BLACKLIST_SOURCE: Record<string, string> = {
  unsubscribe_link: "Unsubscribe link",
  reply_classification: "Reply classification",
  manual: "Added by hand",
  master_inbox: "Master Inbox",
}
const REASON: Record<string, string> = {
  unsubscribed: "Unsubscribed",
  do_not_contact: "Asked not to be contacted",
  current_client: "Current client",
  past_client: "Past client",
  competitor: "Competitor",
  other: "Other",
}
const KEY_TYPE: Record<string, string> = {
  email: "Email address",
  domain: "Domain",
  phone: "Phone",
  place_id: "Google place",
  name_location: "Name and city",
}

const when = (iso: string) => new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })
const who = (ref: ListRef | null) => (ref ? ref.email || ref.name : "—")

interface Row {
  id: string
  keyType: string
  keyValue: string
  reason?: string
  source: string
  campaign: ListRef | null
  lead: ListRef | null
  createdAt: string
}

function AddForm({ label, onAdd }: { label: string; onAdd: (keyType: "email" | "domain", value: string) => Promise<void> }) {
  const [keyType, setKeyType] = useState<"email" | "domain">("email")
  const [value, setValue] = useState("")
  const [busy, setBusy] = useState(false)
  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (!value.trim() || busy) return
    setBusy(true)
    try {
      await onAdd(keyType, value.trim())
      setValue("")
    } finally {
      setBusy(false)
    }
  }
  return (
    <form onSubmit={submit} className="flex flex-wrap items-end gap-3">
      <div className="space-y-1.5">
        <Label htmlFor={`${label}-type`}>Type</Label>
        <Select value={keyType} onValueChange={(v) => setKeyType(v as "email" | "domain")}>
          <SelectTrigger id={`${label}-type`} className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="email">Email address</SelectItem>
            <SelectItem value="domain">Domain</SelectItem>
          </SelectContent>
        </Select>
      </div>
      <div className="min-w-[16rem] flex-1 space-y-1.5">
        <Label htmlFor={`${label}-value`}>{keyType === "email" ? "Email address" : "Domain"}</Label>
        <Input id={`${label}-value`} value={value} onChange={(e) => setValue(e.target.value)} placeholder={keyType === "email" ? "owner@inkco.com" : "inkco.com"} />
      </div>
      <Button type="submit" disabled={busy || !value.trim()}>
        <Plus /> {`Add to the ${label}`}
      </Button>
    </form>
  )
}

function ListTable({ rows, label, withReason, manager, onRemove }: {
  rows: Row[]
  label: string
  withReason?: boolean
  manager: boolean
  onRemove: (row: Row) => void
}) {
  if (!rows.length) return <p className="rounded-xl border bg-card px-5 py-8 text-center text-[13.5px] text-muted-foreground">Nothing on the {label} yet.</p>
  return (
    <div className="overflow-x-auto rounded-xl border bg-card">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>Email / Domain</TableHead>
            {withReason && <TableHead>Reason</TableHead>}
            <TableHead>Source</TableHead>
            <TableHead>Lead</TableHead>
            <TableHead>Campaign</TableHead>
            <TableHead>Added</TableHead>
            {manager && <TableHead className="w-12"><span className="sr-only">Actions</span></TableHead>}
          </TableRow>
        </TableHeader>
        <TableBody>
          {rows.map((r) => (
            <TableRow key={r.id}>
              <TableCell>
                <p className="font-medium">{r.keyValue}</p>
                <p className="text-[12px] text-muted-foreground">{KEY_TYPE[r.keyType] ?? r.keyType}</p>
              </TableCell>
              {withReason && <TableCell>{REASON[r.reason ?? ""] ?? r.reason}</TableCell>}
              <TableCell>{r.source}</TableCell>
              <TableCell>{who(r.lead)}</TableCell>
              <TableCell>{r.campaign?.name ?? "—"}</TableCell>
              <TableCell className="whitespace-nowrap">{when(r.createdAt)}</TableCell>
              {manager && (
                <TableCell>
                  <Button variant="ghost" size="icon" aria-label={`Remove ${r.keyValue} from the ${label}`} onClick={() => onRemove(r)}>
                    <Trash2 />
                  </Button>
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

function RemoveDialog({ row, label, onCancel, onConfirm }: { row: Row | null; label: string; onCancel: () => void; onConfirm: () => void }) {
  return (
    <AlertDialog open={!!row} onOpenChange={(open) => !open && onCancel()}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {row?.keyValue} from the {label}?</AlertDialogTitle>
          <AlertDialogDescription>Campaigns can enroll and email it again. Leads already stopped stay stopped.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>Remove {row?.keyValue}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export function BounceList({ workspaceId, manager }: { workspaceId: string; manager: boolean }) {
  const list = useApi(() => fetchBounces(workspaceId), [workspaceId])
  const [removing, setRemoving] = useState<Row | null>(null)
  const rows: Row[] = (list.data?.items ?? []).map((b) => ({ ...b, source: BOUNCE_SOURCE[b.source] ?? b.source }))
  const add = async (keyType: "email" | "domain", value: string) => {
    try {
      await addBounce(workspaceId, keyType, value)
      toast.success(`Added ${value} to the bounce list`)
      list.reload()
    } catch (e) {
      toast.error("Couldn't add it", { description: errorText(e) })
    }
  }
  const remove = async () => {
    if (!removing) return
    const r = removing
    setRemoving(null)
    try {
      await removeBounce(workspaceId, r.id)
      toast.success(`Removed ${r.keyValue} from the bounce list`)
      list.reload()
    } catch (e) {
      toast.error("Couldn't remove it", { description: errorText(e) })
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted-foreground">Addresses that bounced. Campaigns never send to or enroll them.</p>
      {manager && <AddForm label="bounce list" onAdd={add} />}
      {list.error && !list.data ? <LoadError message={list.error} onRetry={list.reload} /> : !list.data ? <Skeleton className="h-40 w-full rounded-xl" />
        : <ListTable rows={rows} label="bounce list" manager={manager} onRemove={setRemoving} />}
      <RemoveDialog row={removing} label="bounce list" onCancel={() => setRemoving(null)} onConfirm={() => void remove()} />
    </div>
  )
}

export function Blacklist({ workspaceId, manager }: { workspaceId: string; manager: boolean }) {
  const list = useApi(() => fetchBlacklist(workspaceId), [workspaceId])
  const [removing, setRemoving] = useState<Row | null>(null)
  const rows: Row[] = (list.data ?? []).map((e: BlacklistEntry) => ({
    ...e,
    source: e.source ? (BLACKLIST_SOURCE[e.source] ?? e.source) : "—",
  }))
  const add = async (keyType: "email" | "domain", value: string) => {
    try {
      await addToBlacklist(workspaceId, keyType, value)
      toast.success(`Added ${value} to the blacklist`)
      list.reload()
    } catch (e) {
      toast.error("Couldn't add it", { description: errorText(e) })
    }
  }
  const remove = async () => {
    if (!removing) return
    const r = removing
    setRemoving(null)
    try {
      await removeFromBlacklist(workspaceId, r.id)
      toast.success(`Removed ${r.keyValue} from the blacklist`)
      list.reload()
    } catch (e) {
      toast.error("Couldn't remove it", { description: errorText(e) })
    }
  }
  return (
    <div className="space-y-4">
      <p className="text-[13px] text-muted-foreground">
        Do not contact: never emailed, enrolled or found again, in any workspace. The same list as on Coldbrew&apos;s Settings page.
      </p>
      {manager && <AddForm label="blacklist" onAdd={add} />}
      {list.error && !list.data ? <LoadError message={list.error} onRetry={list.reload} /> : !list.data ? <Skeleton className="h-40 w-full rounded-xl" />
        : <ListTable rows={rows} label="blacklist" withReason manager={manager} onRemove={setRemoving} />}
      <RemoveDialog row={removing} label="blacklist" onCancel={() => setRemoving(null)} onConfirm={() => void remove()} />
    </div>
  )
}
