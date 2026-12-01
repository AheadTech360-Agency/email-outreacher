"use client"

// The Master Inbox's list (specs/003-master-inbox US1): views, filters, search and one row per conversation.
import { useEffect, useState } from "react"
import { Inbox as InboxIcon, Search } from "lucide-react"
import { LoadError } from "@/components/config/load-error"
import { TagBadge } from "@/components/config/inbox/tag-menu"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type ConversationList,
  type ConversationRow,
  type InboxFilters,
  type InboxView,
  type Tag,
  TAG_LABEL,
  fetchCampaigns,
  fetchConversations,
  fetchSenders,
  fetchWarmup,
  useApi,
} from "@/lib/config-api"
import { cn } from "@/lib/utils"

const PAGE = 50
const ANY = "any"

export const shortWhen = (iso: string) => {
  const d = new Date(iso)
  const today = new Date()
  return d.toDateString() === today.toDateString()
    ? d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" })
    : d.toLocaleDateString(undefined, { month: "short", day: "numeric" })
}

const VIEWS: { value: InboxView; label: string }[] = [
  { value: "smart", label: "Smart" },
  { value: "nonwarmup", label: "Non-warmup" },
  { value: "all", label: "All" },
]

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = useState(value)
  useEffect(() => {
    const id = setTimeout(() => setV(value), ms)
    return () => clearTimeout(id)
  }, [value, ms])
  return v
}

export function InboxList({
  workspaceId,
  selectedId,
  onSelect,
  refreshKey,
  initial,
}: {
  workspaceId: string
  selectedId: string | null
  onSelect: (row: ConversationRow) => void
  /** Bumped by the page after an action changes a conversation: the list loads again. */
  refreshKey: number
  /** Starting filters, e.g. from a link on the Analytics page's Tags view (specs/005-sending-analytics FR-010). */
  initial?: { view?: InboxView; tag?: Tag; campaignId?: string }
}) {
  const [view, setView] = useState<InboxView>(initial?.view ?? "smart")
  const [unread, setUnread] = useState(false)
  const [archived, setArchived] = useState(false)
  const [campaignId, setCampaignId] = useState(initial?.campaignId ?? ANY)
  const [mailboxId, setMailboxId] = useState(ANY)
  const [tag, setTag] = useState<Tag | typeof ANY>(initial?.tag ?? ANY)
  const [search, setSearch] = useState("")
  const [limit, setLimit] = useState(PAGE)
  const q = useDebounced(search)

  const filters: InboxFilters = {
    view, unread, archived, q, limit,
    campaignId: campaignId === ANY ? undefined : campaignId,
    mailboxId: mailboxId === ANY ? undefined : mailboxId,
    tag: tag === ANY ? undefined : tag,
  }  // prettier-ignore
  const filtered = unread || archived || campaignId !== ANY || mailboxId !== ANY || tag !== ANY || q.trim() !== ""
  const list = useApi<ConversationList>(() => fetchConversations(workspaceId, filters), [workspaceId, view, unread, archived, campaignId, mailboxId, tag, q, limit, refreshKey])
  const campaigns = useApi(() => fetchCampaigns(workspaceId), [workspaceId])
  const senders = useApi(() => fetchSenders(workspaceId), [workspaceId])

  const clear = () => {
    setUnread(false)
    setArchived(false)
    setCampaignId(ANY)
    setMailboxId(ANY)
    setTag(ANY)
    setSearch("")
  }

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <Tabs value={view} onValueChange={(v) => { setView(v as InboxView); setLimit(PAGE) }}>
        <TabsList aria-label="Inbox view">
          {VIEWS.map((v) => (
            <TabsTrigger key={v.value} value={v.value}>
              {v.label}
              {v.value === "smart" && list.data && list.data.counts.smart > 0 && (
                <span className="ml-1.5 rounded-full bg-primary/10 px-1.5 text-[11px] tabular-nums text-primary">{list.data.counts.smart}</span>
              )}
            </TabsTrigger>
          ))}
        </TabsList>
      </Tabs>

      <div className="space-y-1.5">
        <Label htmlFor="inbox-search" className="text-[12.5px] text-muted-foreground">
          Search conversations
        </Label>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
          <Input id="inbox-search" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-8" placeholder="Name, company, address or words" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <FilterSelect label="Campaign" value={campaignId} onChange={setCampaignId}
          options={(campaigns.data ?? []).filter((c) => c.channel === "email").map((c) => ({ value: c.id, label: c.name }))} />
        <FilterSelect label="Mailbox" value={mailboxId} onChange={setMailboxId}
          options={(senders.data ?? []).filter((s) => s.pool === "sending").map((s) => ({ value: s.id, label: s.fromEmail }))} />
        <FilterSelect label="Tag" value={tag} onChange={(v) => setTag(v as Tag | typeof ANY)}
          options={(Object.keys(TAG_LABEL) as Tag[]).map((t) => ({ value: t, label: TAG_LABEL[t] }))} />
        <div className="flex flex-col justify-end gap-1.5 pb-1">
          <CheckboxRow id="inbox-unread" label="Unread only" checked={unread} onChange={setUnread} />
          <CheckboxRow id="inbox-archived" label="Archived" checked={archived} onChange={setArchived} />
        </div>
      </div>

      {list.error && !list.data ? (
        <LoadError message={list.error} onRetry={list.reload} />
      ) : !list.data ? (
        <div className="space-y-2" aria-hidden>
          {[0, 1, 2, 3].map((i) => <Skeleton key={i} className="h-[76px] w-full rounded-lg" />)}
        </div>
      ) : list.data.items.length === 0 ? (
        <Empty view={view} filtered={filtered} onClear={clear} />
      ) : (
        <>
          <ul aria-label="Conversations" className="divide-y overflow-hidden rounded-lg border bg-card">
            {list.data.items.map((row) => (
              <li key={row.id}>
                <Row row={row} selected={row.id === selectedId} onSelect={() => onSelect(row)} />
              </li>
            ))}
          </ul>
          {list.data.total > list.data.items.length && (
            <Button variant="outline" onClick={() => setLimit((l) => l + PAGE)} disabled={list.loading}>
              Load more ({list.data.total - list.data.items.length} more)
            </Button>
          )}
        </>
      )}

      {view === "all" && <WarmupSection workspaceId={workspaceId} />}
    </div>
  )
}

function FilterSelect({ label, value, onChange, options }: { label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  const id = `inbox-filter-${label.toLowerCase()}`
  return (
    <div className="min-w-0 space-y-1.5">
      <Label htmlFor={id} className="text-[12.5px] text-muted-foreground">
        {label}
      </Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full min-w-0">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value={ANY}>Any {label.toLowerCase()}</SelectItem>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

function CheckboxRow({ id, label, checked, onChange }: { id: string; label: string; checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <div className="flex items-center gap-2">
      <Checkbox id={id} checked={checked} onCheckedChange={(v) => onChange(v === true)} />
      <Label htmlFor={id} className="text-[13px] font-normal">
        {label}
      </Label>
    </div>
  )
}

function Row({ row, selected, onSelect }: { row: ConversationRow; selected: boolean; onSelect: () => void }) {
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-current={selected ? "true" : undefined}
      className={cn(
        "flex w-full min-w-0 flex-col gap-1 px-3 py-2.5 text-left outline-none hover:bg-muted/60 focus-visible:bg-muted focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset",
        selected && "bg-muted",
      )}
    >
      <span className="flex min-w-0 items-center gap-2">
        {row.unread && <span className="size-2 flex-none rounded-full bg-primary" aria-hidden />}
        {row.unread && <span className="sr-only">Unread</span>}
        <span className={cn("min-w-0 truncate text-[14px]", row.unread ? "font-semibold" : "font-medium")}>{row.lead.name}</span>
        <span className="flex-none text-[12px] text-muted-foreground tabular-nums">{row.messageCount}</span>
        <span className="ml-auto flex-none text-[12px] text-muted-foreground tabular-nums">{shortWhen(row.lastMessageAt)}</span>
      </span>
      <span className="flex min-w-0 items-center gap-2">
        <span className={cn("min-w-0 truncate text-[13px]", row.unread ? "text-foreground" : "text-muted-foreground")}>{row.subject}</span>
        <TagBadge tag={row.tag} className="ml-auto flex-none" />
      </span>
      <span className="line-clamp-1 text-[12.5px] text-muted-foreground">{row.snippet}</span>
    </button>
  )
}

function Empty({ view, filtered, onClear }: { view: InboxView; filtered: boolean; onClear: () => void }) {
  if (filtered)
    return (
      <section className="rounded-lg border border-dashed px-6 py-10 text-center">
        <h2 className="text-[14px] font-semibold">No conversations match these filters.</h2>
        <p className="mx-auto mt-1 max-w-[40ch] text-[13px] text-muted-foreground">Try fewer filters or other words.</p>
        <Button variant="outline" size="sm" className="mt-4" onClick={onClear}>
          Clear filters
        </Button>
      </section>
    )
  return (
    <section className="rounded-lg border border-dashed px-6 py-10 text-center">
      <InboxIcon className="mx-auto size-5 text-muted-foreground" aria-hidden />
      <h2 className="mt-2 text-[14px] font-semibold">{view === "smart" ? "Nothing needs you right now." : "No conversations yet."}</h2>
      <p className="mx-auto mt-1 max-w-[44ch] text-[13px] text-muted-foreground">
        {view === "smart"
          ? "Replies that need an answer show up here. Out-of-office notes, unsubscribes and bounces are under Non-warmup."
          : "When a lead answers a campaign email, the conversation shows up here."}
      </p>
    </section>
  )
}

function WarmupSection({ workspaceId }: { workspaceId: string }) {
  const warm = useApi(() => fetchWarmup(workspaceId), [workspaceId])
  return (
    <section aria-labelledby="inbox-warmup" className="mt-2 space-y-2">
      <h2 id="inbox-warmup" className="text-[13px] font-semibold">
        Warm-up
      </h2>
      <p className="text-[12.5px] text-muted-foreground">Email your warming mailboxes trade with each other. It never needs an answer.</p>
      {warm.error && !warm.data ? (
        <LoadError message={warm.error} onRetry={warm.reload} />
      ) : !warm.data ? (
        <Skeleton className="h-16 w-full rounded-lg" />
      ) : warm.data.length === 0 ? (
        <p className="rounded-lg border border-dashed px-4 py-4 text-center text-[12.5px] text-muted-foreground">No warm-up email yet.</p>
      ) : (
        <ul className="divide-y rounded-lg border bg-card text-[12.5px]">
          {warm.data.map((w) => (
            <li key={w.id} className="flex min-w-0 items-center gap-2 px-3 py-2">
              <span className="min-w-0 truncate">
                {w.from} → {w.to}
              </span>
              <span className="min-w-0 flex-1 truncate text-muted-foreground">{w.subject}</span>
              {w.landedIn && <span className="flex-none text-muted-foreground">{w.landedIn === "spam" ? "Spam" : "Inbox"}</span>}
              <span className="flex-none text-muted-foreground tabular-nums">{shortWhen(w.sentAt)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
