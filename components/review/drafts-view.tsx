"use client"

import { FacetFilters } from "@/components/facet-filters"
import { pickFacets, PRESENCE_OPTIONS, RECENT_OPTIONS, SCORE_OPTIONS } from "@/lib/facets"
import { type EmailFilters as EmailListFilters, fetchEmail, fetchEmailBriefs, fetchEmailIds, fetchEmailsPage } from "@/lib/lists"
import { useDebounced } from "@/lib/use-debounced"

import Link from "next/link"
import { Suspense, useMemo, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { ArrowLeft, ArrowRight, Check, ExternalLink, Inbox, RotateCcw, Save, Send, Sparkles, X } from "lucide-react"
import { toast } from "sonner"
import { BackendError, WorkspaceGate } from "@/components/companies/backend-state"
import { ListTools } from "@/components/list-tools"
import { Pager } from "@/components/pager"
import { reviewOrderAfterChange, reviewShortcut } from "@/lib/review-shortcuts"
import { DeleteRecordsButton } from "@/components/delete-records-button"
import { ConfirmDialog } from "@/components/confirm-dialog"
import { EmptyState } from "@/components/empty-state"
import { FeedbackControl } from "@/components/feedback/feedback-control"
import { ManagerOnly } from "@/components/manager-only"
import { Pill, type PillTone } from "@/components/status"
import { TableSkeleton } from "@/components/table-skeleton"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { Textarea } from "@/components/ui/textarea"
import { type EmailDraft, type EmailStatus, approveEmails, fetchEmailCounts, generateEmails, queueEmails, updateEmail, useApi } from "@/lib/api"
import { confirmKind, confirmNote, needsConfirm } from "@/lib/email-status"
import { formatUsd, shortDate } from "@/lib/format"
import { useStore } from "@/lib/store"
import { cn } from "@/lib/utils"

// Each tab reads only its own statuses from the backend, a page at a time; `statuses` undefined is every status.
const FILTERS: { value: string; label: string; statuses?: EmailStatus[]; test: (s: EmailStatus) => boolean }[] = [
  { value: "review", label: "To review", statuses: ["draft", "edited"], test: (s) => s === "draft" || s === "edited" },
  { value: "approved", label: "Approved", statuses: ["approved"], test: (s) => s === "approved" },
  { value: "sequence", label: "In sequence", statuses: ["queued", "sent"], test: (s) => s === "queued" || s === "sent" },
  { value: "skipped", label: "Skipped", statuses: ["skipped"], test: (s) => s === "skipped" },
  { value: "all", label: "All", test: () => true },
]


const STATUS: Record<EmailStatus, { label: string; tone: PillTone }> = {
  draft: { label: "Draft", tone: "info" },
  edited: { label: "Edited", tone: "info" },
  approved: { label: "Approved", tone: "positive" },
  queued: { label: "Queued", tone: "info" },
  sent: { label: "Sent", tone: "neutral" },
  skipped: { label: "Skipped", tone: "neutral" },
}

const name = (d: EmailDraft) => `${d.lead.firstName} ${d.lead.lastName}`.trim() || d.lead.email || "Unnamed lead"
const errorText = (e: unknown) => (e instanceof Error ? e.message : undefined)

/** A risky address (may bounce) or a website one (orders@, a shared inbox): queued only once confirmed on its own. */
const isRisky = (d: EmailDraft) => needsConfirm(d.lead.emailStatus)

/** Put approved emails into their ICP's campaign in Coldbrew Sending; says what was skipped and why. `riskyOk` are the
 * risky addresses a person confirmed; other risky ones are left out. */
async function queue(wsId: string, ids: string[], riskyOk: string[] = []) {
  const id = toast.loading(`Queueing ${ids.length} email${ids.length === 1 ? "" : "s"}…`)
  try {
    const r = await queueEmails(wsId, ids, riskyOk)
    const skipped = r.results.filter((x) => x.status === "skipped")
    const warnings = [...new Set(r.results.filter((x) => x.status === "queued" && x.reason).map((x) => x.reason))].join(" ")
    if (warnings) toast.warning("Queued, but the campaign needs attention", { description: warnings })
    const reasons = [...new Set(skipped.map((x) => x.reason))].slice(0, 3).join(" ")
    if (r.queued)
      toast.success(`${r.queued} queued in Coldbrew Sending`, {
        id,
        description: `Sending has started on the campaign's schedule.${skipped.length ? ` ${skipped.length} skipped: ${reasons}` : ""}`,
      })
    else toast.error("None were queued", { id, description: reasons || undefined })
    return r.queued > 0
  } catch (e) {
    toast.error("Couldn't queue them", { id, description: errorText(e) })
    return false
  }
}

/** Real drafted emails: what Claude wrote, why, and the review actions. Nothing here sends email. */
export function DraftsView({ icpId }: { icpId?: string }) {
  return <Suspense fallback={<TableSkeleton rows={6} />}><DraftsWorkspace icpId={icpId} /></Suspense>
}

function DraftsWorkspace({ icpId }: { icpId?: string }) {
  const params = useSearchParams()
  const pathname = usePathname()
  const router = useRouter()
  const emailId = params.get("email")
  const clearEmailLink = () => {
    if (!emailId) return
    const next = new URLSearchParams(params.toString())
    next.delete("email")
    router.replace(`${pathname}${next.size ? `?${next}` : ""}`, { scroll: false })
  }
  return <WorkspaceGate>{(wsId) => <Drafts key={`${wsId}-${icpId ?? "all"}-${emailId ?? ""}`} wsId={wsId}
    icpId={icpId} initialEmailId={emailId} onClearEmailLink={clearEmailLink} />}</WorkspaceGate>
}

function Drafts({ wsId, icpId, initialEmailId, onClearEmailLink }: {
  wsId: string; icpId?: string; initialEmailId: string | null; onClearEmailLink: () => void
}) {
  const [filter, setFilter] = useState("review")
  const { icps } = useStore()
  const [search, setSearch] = useState("")
  const [extra, setExtra] = useState<Record<string, string>>({})
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const [order, setOrder] = useState<string[]>([])
  const [openId, setOpenId] = useState<string | null>(initialEmailId)
  const [confirming, setConfirming] = useState(false)
  const [queueing, setQueueing] = useState(false)
  // Risky addresses are queued only when ticked in the confirm dialog: each batch of them is its own decision.
  const [includeRisky, setIncludeRisky] = useState(false)
  // Goes up after any change, so the page, the counts, the approved emails and the open email are read again.
  const [version, setVersion] = useState(0)
  // Drafts ticked on the list, to approve together. Cleared whenever the list changes.
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [approving, setApproving] = useState(false)

  // The server filters, counts and pages; typing waits for a pause before it asks.
  const typedSearch = useDebounced(search)
  const filters: EmailListFilters = useMemo(() => ({
    statuses: FILTERS.find((f) => f.value === filter)?.statuses, icpId, icp: extra.icp, search: typedSearch, scoreBand: extra.scoreBand,
    hook: extra.hookState, flags: extra.flags, rating: extra.rating, written: extra.written,
  }), [filter, icpId, extra.icp, typedSearch, extra.scoreBand, extra.hookState, extra.flags, extra.rating, extra.written])  // prettier-ignore
  const emails = useApi(() => fetchEmailsPage(wsId, filters, page, pageSize), [wsId, filters, page, pageSize, version])
  const counts = useApi(() => fetchEmailCounts(wsId, icpId), [wsId, icpId, version])
  // Queue all covers every approved email in this ICP or workspace, whatever the search: just who they're to.
  const approvedList = useApi(() => fetchEmailBriefs(wsId, { statuses: ["approved"], icpId }), [wsId, icpId, version])
  // The open email is read on its own, so it stays open whatever happens to it (approved, skipped, back to review).
  const opened = useApi(() => (openId ? fetchEmail(wsId, openId) : Promise.resolve(null)), [wsId, openId, version])
  // An email opened from a link: the drawer steps through the list it's on.
  const linked = useApi(() => (initialEmailId ? fetchEmailIds(wsId, filters) : Promise.resolve(null)), [wsId, initialEmailId])

  if (emails.error && !emails.data) return <BackendError message={emails.error} onRetry={emails.reload} />
  if (!emails.data) return <TableSkeleton rows={6} />

  const shown = emails.data.items
  const total = emails.data.total
  const byStatus = emails.data.statuses
  if (!shown.length && total > 0 && page > 1) setPage(Math.max(1, Math.ceil(total / pageSize)))
  const navigation = order.length ? order : (linked.data ?? shown.map((d) => d.id))
  const currentIndex = navigation.indexOf(openId ?? "")
  const openEmail = (id: string) => {
    setOpenId(id)
    setOrder(shown.map((d) => d.id))
    // Previous and next step through every match, on every page, in this order.
    void fetchEmailIds(wsId, filters).then(setOrder).catch(() => {})
  }
  const fromPage = shown.find((d) => d.id === openId)
  const open = openId ? (opened.data?.id === openId ? opened.data : (fromPage ?? null)) : null
  const approved = approvedList.data ?? []
  // Tab badges: how many in each tab under the same search and filters.
  const tabCount = (f: (typeof FILTERS)[number]) =>
    Object.entries(byStatus).reduce((n, [s, c]) => (f.test(s as EmailStatus) ? n + (c ?? 0) : n), 0)
  const reload = () => { setPicked(new Set()); setVersion((v) => v + 1) }
  const reviewable = (d: EmailDraft) => d.status === "draft" || d.status === "edited"
  const pickable = shown.filter(reviewable)
  const pagePicked = pickable.length > 0 && pickable.every((d) => picked.has(d.id))
  const togglePick = (id: string) => setPicked((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const togglePage = () => setPicked((current) => {
    const next = new Set(current)
    for (const d of pickable) if (pagePicked) next.delete(d.id); else next.add(d.id)
    return next
  })
  // To review under the current search and filters, on every page.
  const toReview = tabCount(FILTERS[0])
  const approve = async (ids: string[] | "all") => {
    setApproving(true)
    const id = toast.loading(ids === "all" ? `Approving ${toReview}…` : `Approving ${ids.length}…`)
    try {
      const chosen = ids === "all" ? await fetchEmailIds(wsId, { ...filters, statuses: ["draft", "edited"] }) : ids
      const r = await approveEmails(wsId, chosen)
      toast.success(`${r.approved.length} approved`, { id, description: "They're in the Approved tab, ready to queue. Nothing was sent." })
      reload()
    } catch (e) {
      toast.error("Couldn't approve them", { id, description: errorText(e) })
    }
    setApproving(false)
  }
  const risky = approved.filter((d) => needsConfirm(d.emailStatus))
  const toQueue = includeRisky ? approved.length : approved.length - risky.length

  const queueApproved = async () => {
    setQueueing(true)
    const ids = approved.filter((d) => includeRisky || !needsConfirm(d.emailStatus)).map((d) => d.id)
    if (ids.length && (await queue(wsId, ids, includeRisky ? risky.map((d) => d.id) : []))) reload()
    setQueueing(false)
  }

  if (counts.data && Object.values(counts.data).every((n) => !n))
    return (
      <EmptyState
        icon={Inbox}
        title="No drafts yet"
        description="Pick people who are leads on the People page and choose Write emails. Their drafts land here for review."
        action={
          <Button asChild variant="outline">
            <Link href="/people">Go to People</Link>
          </Button>
        }
      />
    )

  return (
    <div className="space-y-4">
      <ListTools wsId={wsId} scope={`review-${icpId ?? "all"}`} filters={{ search, filter, ...extra }}
        onApply={(v) => { setExtra(pickFacets(v, ["icp","scoreBand","hookState","flags","rating","written"])); setSearch(v.search ?? ""); setFilter(FILTERS.some((f) => f.value === v.filter) ? v.filter : "review"); setPage(1); setPicked(new Set()) }} onRefresh={reload} />
      <Input aria-label="Search review emails" placeholder="Search person, company, address, subject or email text"
        className="max-w-lg" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); setPicked(new Set()) }} />
      <FacetFilters values={extra} onChange={(value) => { setExtra(value); setPage(1); setPicked(new Set()) }} count={total} fields={[{key:"icp",label:"ICP",options:[{value:"none",label:"No ICP"},...icps.map((i)=>({value:i.id,label:i.name}))]},{key:"scoreBand",label:"Email score",options:SCORE_OPTIONS},{key:"hookState",label:"Post hook",options:PRESENCE_OPTIONS},{key:"flags",label:"Flags needing attention",options:PRESENCE_OPTIONS},{key:"rating",label:"Feedback rating",options:[{value:"good",label:"Good"},{value:"bad",label:"Needs work"},{value:"unrated",label:"Not rated"}]},{key:"written",label:"Written date",options:RECENT_OPTIONS}]} />
      <div className="flex flex-wrap items-center gap-1.5">
        <div role="tablist" aria-label="Filter drafts" className="flex flex-wrap gap-1.5">
          {FILTERS.map((f) => (
            <button
              key={f.value}
              type="button"
              role="tab"
              aria-selected={filter === f.value}
              onClick={() => { setFilter(f.value); setPage(1); setPicked(new Set()) }}
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50",
                filter === f.value ? "border-data bg-data/10 font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
              )}
            >
              {f.label} <span className="tabular-nums opacity-70">{tabCount(f)}</span>
            </button>
          ))}
        </div>
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {picked.size > 0 ? (
            <>
              <Button size="sm" variant="ghost" disabled={approving} onClick={() => setPicked(new Set())}>
                Clear
              </Button>
              <Button size="sm" variant="outline" disabled={approving} onClick={() => void approve([...picked])}>
                <Check /> Approve {picked.size} selected
              </Button>
            </>
          ) : (
            toReview > 0 && (filter === "review" || filter === "all") && (
              <Button size="sm" variant="outline" disabled={approving} onClick={() => void approve("all")}
                title="Approves every email to review under this search and these filters, on every page. Nothing is sent.">
                <Check /> Approve all {toReview}
              </Button>
            )
          )}
          {approved.length > 0 && (
            <Button size="sm" disabled={queueing} onClick={() => setConfirming(true)}>
              <Send /> Queue all {approved.length} approved
            </Button>
          )}
        </div>
      </div>
      <ConfirmDialog
        open={confirming}
        onOpenChange={setConfirming}
        title={`Queue ${toQueue} approved email${toQueue === 1 ? "" : "s"}?`}
        description="This queues all approved emails in the current ICP or workspace, including those outside your search. Each lead goes into their ICP's campaign in Coldbrew Sending, with four emails (the first and three follow-ups): Coldbrew writes each follow-up a day before it's due, only if there's no reply. This starts sending: their first emails go out on the campaign's schedule. A paused campaign stays paused. Queued emails can't be edited here."
        confirmLabel="Queue them"
        onConfirm={() => {
          setConfirming(false)
          void queueApproved()
        }}
      >
        {risky.length > 0 && (
          <div className="space-y-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
            <p>{risky.length === 1 ? "1 needs" : `${risky.length} need`} your OK first:</p>
            <p className="max-h-32 overflow-y-auto text-xs">
              {risky.map((d) => `${d.leadName} (${confirmKind(d.emailStatus)})`).join(", ")}.
            </p>
            {[...new Set(risky.map((d) => d.emailStatus))].map((s) => (
              <p key={s} className="text-xs">
                {confirmNote(s)}
              </p>
            ))}
            <label className="flex cursor-pointer items-center gap-2">
              <input type="checkbox" checked={includeRisky} onChange={(e) => setIncludeRisky(e.target.checked)} />
              Queue {risky.length === 1 ? "it" : "them"} too
            </label>
          </div>
        )}
      </ConfirmDialog>

      {total === 0 ? (
        <EmptyState icon={Inbox} title="Nothing here" description="Try another search or filter." />
      ) : (
        <div className="overflow-x-auto rounded-lg border">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8">
                  <Checkbox aria-label="Select the drafts on this page" checked={pagePicked} disabled={!pickable.length || approving}
                    onCheckedChange={togglePage} />
                </TableHead>
                <TableHead>Person</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Hook</TableHead>
                <TableHead className="text-right">Score</TableHead>
                <TableHead>Status</TableHead>
                <TableHead>Written</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {shown.map((d) => (
                <TableRow key={d.id} className="cursor-pointer" data-state={picked.has(d.id) ? "selected" : undefined} onClick={() => openEmail(d.id)}>
                  <TableCell className="w-8" onClick={(e) => e.stopPropagation()}>
                    {reviewable(d) && (
                      <Checkbox aria-label={`Select ${name(d)}`} checked={picked.has(d.id)} disabled={approving} onCheckedChange={() => togglePick(d.id)} />
                    )}
                  </TableCell>
                  <TableCell className="max-w-56">
                    <p className="truncate font-medium">{name(d)}</p>
                    <p className="truncate text-[13px] text-muted-foreground">
                      {[d.lead.title, d.lead.company].filter(Boolean).join(" · ") || "—"}
                    </p>
                  </TableCell>
                  <TableCell className="max-w-96">
                    <p className="truncate font-medium">{d.subject}</p>
                    <p className="truncate text-[13px] text-muted-foreground">{d.body.split("\n")[0]}</p>
                  </TableCell>
                  <TableCell>
                    {d.hook ? <Pill tone="info">From a post · {d.relevance}/5</Pill> : <Pill>No hook</Pill>}
                  </TableCell>
                  <TableCell className="text-right tabular-nums" title={`Claude's own confidence: ${d.confidence}`}>
                    {d.score ?? "—"}
                  </TableCell>
                  <TableCell>
                    <Pill tone={STATUS[d.status].tone}>{STATUS[d.status].label}</Pill>
                  </TableCell>
                  <TableCell className="whitespace-nowrap text-muted-foreground">{shortDate(d.createdAt)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {total > 0 && <Pager page={page} pageSize={pageSize} total={total} onPage={setPage} onPageSize={(size) => { setPageSize(size); setPage(1) }} />}
      {open && (
        <DraftSheet
          key={open.id + open.updatedAt}
          wsId={wsId}
          draft={open}
          position={currentIndex + 1} total={navigation.length} previousId={navigation[currentIndex - 1]} nextId={navigation[currentIndex + 1]}
          onNavigate={setOpenId}
          onClose={() => { setOpenId(null); onClearEmailLink() }}
          onChanged={(next) => {
            if (next) {
              setOrder((current) => reviewOrderAfterChange(current, openId, next))
              setOpenId(next)
            }
            reload()
          }}
        />
      )}
    </div>
  )
}

function DraftSheet({
  wsId,
  draft,
  onClose,
  onChanged,
  previousId, nextId, onNavigate, position, total,
}: {
  previousId?: string; nextId?: string; onNavigate: (id: string) => void; position: number; total: number
  wsId: string
  draft: EmailDraft
  onClose: () => void
  /** After any change; with the new draft's id when it was rewritten. */
  onChanged: (nextId?: string) => void
}) {
  const [subject, setSubject] = useState(draft.subject)
  const [body, setBody] = useState(draft.body)
  const [instruction, setInstruction] = useState("")
  const [busy, setBusy] = useState("")
  const [confirmRisky, setConfirmRisky] = useState(false)
  const [feedbackDirty, setFeedbackDirty] = useState(false)
  const [pendingNavigation, setPendingNavigation] = useState<string | null>(null)
  const dirty = subject.trim() !== draft.subject || body.trim() !== draft.body
  // Once queued, the text is in Coldbrew Sending's campaign, so it's no longer edited here.
  const sent = draft.status === "sent" || draft.status === "queued"

  const save = async (status?: "draft" | "approved" | "skipped", advance = false) => {
    if (advance && feedbackDirty) { toast.error("Save your feedback before moving to the next email"); return }
    setBusy(status ?? "save")
    try {
      await updateEmail(wsId, draft.id, { ...(dirty ? { subject: subject.trim(), body: body.trim() } : {}), ...(status ? { status } : {}) })
      toast.success(
        status === "approved" ? "Approved" : status === "skipped" ? "Skipped" : status === "draft" ? "Back to review" : "Saved your edits",
      )
      onChanged(advance ? nextId : undefined)
      if (advance && !nextId) onClose()
    } catch (e) {
      toast.error("Couldn't save it", { description: errorText(e) })
    } finally {
      setBusy("")
    }
  }

  const rewrite = async () => {
    setBusy("rewrite")
    const id = toast.loading(`Rewriting ${name(draft)}'s email…`)
    try {
      const r = await generateEmails(wsId, [draft.lead.id], instruction)
      const [result] = r.results
      if (result?.status !== "drafted") throw new Error(result?.reason ?? "It wasn't rewritten.")
      toast.success("Rewritten", { id, description: `Claude cost ${formatUsd(r.costUsd)}.` })
      onChanged(result.emailId ?? undefined)
    } catch (e) {
      toast.error("Couldn't rewrite it", { id, description: errorText(e) })
    } finally {
      setBusy("")
    }
  }

  const navigate = (id: string) => {
    if (busy) return
    if (dirty || feedbackDirty) { setPendingNavigation(id); return }
    if (id === "__close__") onClose()
    else onNavigate(id)
  }
  return (
    <Sheet open onOpenChange={(o) => !o && navigate("__close__")}>
      <SheetContent onKeyDown={(e) => {
        if (e.defaultPrevented || e.altKey || busy || pendingNavigation) return
        const target = e.target as HTMLElement
        const editing = !!target.closest("input, textarea, select, [contenteditable=true], [role=combobox]")
        const action = reviewShortcut(e.key, e.ctrlKey || e.metaKey, editing)
        if (action === "approve" && editing && !["draft-subject", "draft-body"].includes(target.id)) return
        if (action === "approve" && !sent && subject.trim() && body.trim()) { e.preventDefault(); void save("approved", true) }
        if (action === "next" && nextId) { e.preventDefault(); navigate(nextId) }
        if (action === "previous" && previousId) { e.preventDefault(); navigate(previousId) }
      }} className="w-full! gap-0 overflow-y-auto sm:max-w-xl!">
        <ConfirmDialog open={!!pendingNavigation} onOpenChange={(value) => !value && setPendingNavigation(null)}
          title="Discard unsaved edits?" description="Your email edits or feedback have not been saved. Save them first or discard them to continue."
          confirmLabel="Discard edits" destructive onConfirm={() => { const target = pendingNavigation; setPendingNavigation(null); if (target === "__close__") onClose(); else if (target) onNavigate(target) }} />
        <div className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-3 pr-12">
          <div><p className="text-sm font-medium">{position} of {total} emails</p><p className="text-xs text-muted-foreground">J / K: next / previous. Ctrl+Enter: approve and next. Typing is protected.</p></div>
          <div className="flex gap-1"><Button size="icon-sm" variant="outline" aria-label="Previous review email" disabled={!previousId || !!busy} onClick={() => previousId && navigate(previousId)}><ArrowLeft /></Button>
            <Button size="icon-sm" variant="outline" aria-label="Next review email" disabled={!nextId || !!busy} onClick={() => nextId && navigate(nextId)}><ArrowRight /></Button></div>
        </div>
        <SheetHeader className="px-5 pt-5 pb-4">
          <SheetTitle className="text-lg">{name(draft)}</SheetTitle>
          <SheetDescription>
            {[draft.lead.title, draft.lead.company].filter(Boolean).join(" at ") || "No title"}
            {draft.lead.email ? ` · ${draft.lead.email}` : " · no email address yet"}
          </SheetDescription>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <Pill tone={STATUS[draft.status].tone}>{STATUS[draft.status].label}</Pill>
            {draft.score !== null && <Pill tone={draft.score >= 70 ? "positive" : draft.score >= 40 ? "warning" : "negative"}>Score {draft.score}</Pill>}
            <span className="text-xs text-muted-foreground tabular-nums">
              Confidence {draft.confidence} · cost {formatUsd(draft.costUsd)}
              {draft.flags.length ? ` · ${draft.flags.map((f) => f.replaceAll("_", " ")).join(", ")}` : ""}
            </span>
          </div>
        </SheetHeader>

        <section className="space-y-3 border-t border-rule px-5 py-4">
          <div className="space-y-1.5">
            <Label htmlFor="draft-subject">Subject</Label>
            <Input id="draft-subject" value={subject} disabled={sent} onChange={(e) => setSubject(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="draft-body">Body</Label>
            <Textarea id="draft-body" rows={10} value={body} disabled={sent} onChange={(e) => setBody(e.target.value)} />
            {draft.edited && <p className="text-xs text-muted-foreground">Edited. Claude&apos;s original is kept.</p>}
          </div>
          {!sent && (
            <div className="flex flex-wrap gap-2">
              {dirty && (
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void save()}>
                  <Save /> Save edits
                </Button>
              )}
              {draft.status !== "approved" && <Button size="sm" variant="outline" disabled={!!busy || !subject.trim() || !body.trim()} onClick={() => void save("approved", true)}><Check /> Approve and next</Button>}
              {draft.status !== "approved" && (
                <Button size="sm" disabled={!!busy || !subject.trim() || !body.trim()} onClick={() => void save("approved")}>
                  <Check /> {dirty ? "Save and approve" : "Approve"}
                </Button>
              )}
              {draft.status !== "skipped" && (
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void save("skipped")}>
                  <X /> Skip
                </Button>
              )}
              {(draft.status === "approved" || draft.status === "skipped") && (
                <Button size="sm" variant="outline" disabled={!!busy} onClick={() => void save("draft")}>
                  <RotateCcw /> Back to review
                </Button>
              )}
              {draft.status === "approved" && !dirty && (
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!!busy}
                  onClick={async () => {
                    if (isRisky(draft)) return setConfirmRisky(true)
                    setBusy("queue")
                    if (await queue(wsId, [draft.id])) onChanged()
                    setBusy("")
                  }}
                >
                  <Send /> Queue for sending
                </Button>
              )}
              <ConfirmDialog
                open={confirmRisky}
                onOpenChange={setConfirmRisky}
                title={`Queue it to a ${confirmKind(draft.lead.emailStatus)}?`}
                description={`${draft.lead.email}: ${confirmNote(draft.lead.emailStatus)}`}
                confirmLabel="Queue it anyway"
                onConfirm={async () => {
                  setConfirmRisky(false)
                  setBusy("queue")
                  if (await queue(wsId, [draft.id], [draft.id])) onChanged()
                  setBusy("")
                }}
              />
            </div>
          )}
          <p className="text-xs text-muted-foreground">
            {draft.status === "queued"
              ? "Queued in its ICP's campaign in Coldbrew Sending. Follow-ups are written a day before they're due, only if there's no reply."
              : "Approving marks it ready. Queueing sends it: it goes into Coldbrew Sending and out on the campaign's schedule."}
          </p>
        </section>

        {draft.scoreReasons.length > 0 && (
          <section className="space-y-2 border-t border-rule px-5 py-4">
            <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Why it scored {draft.score}</h3>
            <ul className="list-disc space-y-0.5 pl-5 text-[13px]">
              {draft.scoreReasons.map((r) => (
                <li key={r}>{r}</li>
              ))}
            </ul>
            <p className="text-xs text-muted-foreground">Scored against the emails rated good and bad and the sample email.</p>
          </section>
        )}

        <section className="space-y-2 border-t border-rule px-5 py-4">
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Why this email</h3>
          {draft.hook ? (
            <>
              <p className="text-[13px]">
                <span className="font-medium">Hook:</span> {draft.hook}
              </p>
              {draft.chosenPost && (
                <blockquote className="rounded-md bg-muted/50 px-3 py-2 text-[13px] leading-relaxed">
                  <a href={draft.chosenPost.url} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:underline">
                    {draft.chosenPost.whose === "person" ? "Their" : "Their company's"} {draft.chosenPost.source} post
                    {draft.chosenPost.postedAt ? `, ${shortDate(draft.chosenPost.postedAt)}` : ""} <ExternalLink className="size-3" aria-hidden />
                  </a>
                  <span className="mt-1 line-clamp-6 block">{draft.chosenPost.text || "No text"}</span>
                </blockquote>
              )}
            </>
          ) : (
            <p className="text-[13px] text-muted-foreground">
              No hook: there were no posts to read, or none worth mentioning. The email opens on their role or company instead.
            </p>
          )}
          {draft.points.length > 0 && (
            <div className="space-y-1 pt-1">
              <p className="text-xs text-muted-foreground">Hooks found, best first</p>
              <ol className="list-decimal space-y-1.5 pl-5 text-[13px]">
                {draft.points.map((p) => (
                  <li key={p.rank}>
                    {p.hook || p.point} <span className="text-muted-foreground tabular-nums">({p.relevance}/5)</span>
                    <span className="block text-xs text-muted-foreground">
                      {[p.source, p.hook ? p.point : "", p.why].filter(Boolean).join(" · ")}
                    </span>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </section>

        <section className="space-y-2 border-t border-rule px-5 py-4">
          <DeleteRecordsButton workspaceId={wsId} kind="email" ids={[draft.id]} disabled={!!busy}
            onDeleted={() => { onChanged(); onClose() }} />
          <h3 className="text-xs font-medium tracking-wide text-muted-foreground uppercase">Rate it</h3>
          <p className="text-xs text-muted-foreground">
            Good and bad emails are shown to Claude as examples for this ICP next time.
            {draft.examplesUsed ? ` This one was written with ${draft.examplesUsed} rated examples.` : ""}
          </p>
          <FeedbackControl key={draft.feedback?.updatedAt ?? "unrated"} workspaceId={wsId} draft={draft} onDirtyChange={setFeedbackDirty} onSaved={() => onChanged()} />
        </section>

        {!sent && (
          <section className="space-y-2 border-t border-rule px-5 py-4">
            <Label htmlFor="draft-instruction">Rewrite with Claude</Label>
            <Input
              id="draft-instruction"
              placeholder="Optional: shorter, mention their new store…"
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
            />
            <p className="text-xs text-muted-foreground">Runs hook selection and the email again, replacing this draft and your edits.</p>
            <ManagerOnly><Button size="sm" variant="outline" disabled={!!busy} onClick={() => void rewrite()}>
              <Sparkles /> {busy === "rewrite" ? "Rewriting…" : "Rewrite"}
            </Button></ManagerOnly>
          </section>
        )}
      </SheetContent>
    </Sheet>
  )
}
