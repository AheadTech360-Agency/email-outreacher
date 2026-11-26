"use client"

import Link from "next/link"
import { useState } from "react"
import { ChevronDown, Download, ExternalLink } from "lucide-react"
import { toast } from "sonner"
import { ColumnPicker, type ColumnDef, downloadRowsCsv, safeHref, useColumns } from "@/components/column-picker"
import { ManagerOnly } from "@/components/manager-only"
import { Pill, type PillTone } from "@/components/status"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type QuickstartDetail, type QuickstartRunCompany, decideCompanies, fetchQuickstartCompanies, useApi } from "@/lib/api"
import { shortDate } from "@/lib/format"

const STATUS: Record<string, { label: string; tone: PillTone }> = {
  found: { label: "To verify", tone: "neutral" },
  review: { label: "To approve", tone: "warning" },
  qualified: { label: "Qualified", tone: "positive" },
  not_fit: { label: "Not a fit", tone: "warning" },
  error: { label: "Couldn't finish", tone: "negative" },
}

const TABS: { value: string; label: string }[] = [
  { value: "all", label: "All" },
  { value: "qualified", label: "Qualified" },
  { value: "review", label: "To approve" },
  { value: "not_fit", label: "Not a fit" },
  { value: "found", label: "To verify" },
  { value: "error", label: "Couldn't finish" },
]

// Only an http(s) address becomes a link; anything else is shown as text (column-picker.safeHref).
const link = (raw: string | null, label?: string) => {
  const href = safeHref(raw)
  if (!raw) return <span className="text-muted-foreground">—</span>
  if (!href) return <span>{raw}</span>
  return (
    <a href={href} target="_blank" rel="noreferrer" className="hover:underline" onClick={(e) => e.stopPropagation()}>
      {label ?? raw.replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "")}
    </a>
  )
}
const plain = (v: string | number | null | undefined) => (v === null || v === undefined || v === "" ? "" : String(v))
const statusLabel = (s: string) => STATUS[s]?.label ?? s

/** Every column the table and its CSV can have. */
const COLUMNS: ColumnDef<QuickstartRunCompany>[] = [
  {
    key: "name",
    label: "Company",
    cell: (c) => (
      <Link href={`/companies/${c.id}`} className="font-medium hover:underline" onClick={(e) => e.stopPropagation()}>
        {c.name}
      </Link>
    ),
    text: (c) => c.name,
  },
  { key: "status", label: "Status", cell: (c) => <Pill tone={STATUS[c.status]?.tone ?? "neutral"}>{statusLabel(c.status)}</Pill>, text: (c) => statusLabel(c.status) },
  { key: "score", label: "Score", cell: (c) => c.score ?? "—", text: (c) => plain(c.score), className: "text-right tabular-nums" },
  { key: "website", label: "Website", cell: (c) => link(c.website), text: (c) => plain(c.website) },
  { key: "domain", label: "Domain", cell: (c) => c.domain || "—", text: (c) => plain(c.domain) },
  { key: "phone", label: "Phone", cell: (c) => c.phone || "—", text: (c) => plain(c.phone) },
  { key: "city", label: "City", cell: (c) => c.city || "—", text: (c) => plain(c.city) },
  { key: "state", label: "State", cell: (c) => c.state || "—", text: (c) => plain(c.state) },
  { key: "linkedin", label: "LinkedIn", cell: (c) => link(c.linkedinUrl, c.linkedinUrl ? "Page" : undefined), text: (c) => plain(c.linkedinUrl) },
  { key: "instagram", label: "Instagram", cell: (c) => link(c.instagramUrl), text: (c) => plain(c.instagramUrl) },
  { key: "facebook", label: "Facebook", cell: (c) => link(c.facebookUrl), text: (c) => plain(c.facebookUrl) },
  { key: "twitter", label: "X (Twitter)", cell: (c) => link(c.twitterUrl), text: (c) => plain(c.twitterUrl) },
  { key: "people", label: "People found", cell: (c) => c.people, text: (c) => String(c.people), className: "text-right tabular-nums" },
  { key: "summary", label: "Summary", cell: (c) => <span className="line-clamp-2 max-w-96 whitespace-normal">{c.summary || "—"}</span>, text: (c) => plain(c.summary) },
  { key: "reason", label: "Why", cell: (c) => <span className="line-clamp-2 max-w-96 whitespace-normal">{c.reason || "—"}</span>, text: (c) => plain(c.reason) },
  { key: "verified", label: "Verified", cell: (c) => (c.verifiedAt ? shortDate(c.verifiedAt) : "—"), text: (c) => plain(c.verifiedAt?.slice(0, 10)) },
  { key: "found", label: "Found", cell: (c) => shortDate(c.foundAt), text: (c) => c.foundAt.slice(0, 10) },
]
const USUAL = ["name", "status", "score", "website", "phone", "city", "state", "people"]
const PAGE = 100

/** Every company a run took, as a table like a spreadsheet: each name opens the company, pick the columns and rows,
 * approve the ones waiting, and download them as a CSV (all of them, however many). */
export function RunCompanies({ wsId, run, onChanged }: { wsId: string; run: QuickstartDetail; onChanged: () => void }) {
  // Reloaded as the run works: the verifying and people steps change what's here.
  const companies = useApi(
    () => fetchQuickstartCompanies(wsId, run.id),
    [wsId, run.id, run.companies.length, run.steps.research?.done ?? 0, run.steps.people?.done ?? 0, run.status],
  )
  const { visible, shown, toggle, reset } = useColumns("quickstart-companies", COLUMNS, USUAL)
  const [tab, setTab] = useState("all")
  const [picked, setPicked] = useState<Set<string>>(new Set())
  const [visibleRows, setVisibleRows] = useState(PAGE)
  const [busy, setBusy] = useState(false)
  const all = companies.data ?? []
  if (!all.length) return null

  const count = (status: string) => (status === "all" ? all.length : all.filter((c) => c.status === status).length)
  const rows = tab === "all" ? all : all.filter((c) => c.status === tab)
  const shownRows = rows.slice(0, visibleRows)
  const chosen = all.filter((c) => picked.has(c.id))
  const onPage = shownRows.length > 0 && shownRows.every((c) => picked.has(c.id))
  const waiting = all.filter((c) => c.status === "review")
  const slug = run.icpName.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "companies"
  const save = (which: QuickstartRunCompany[], columns: ColumnDef<QuickstartRunCompany>[]) =>
    downloadRowsCsv(`${slug}-companies-${run.createdAt.slice(0, 10)}.csv`, which, columns)
  const toggleRow = (id: string, on: boolean) =>
    setPicked((p) => {
      const next = new Set(p)
      if (on) next.add(id)
      else next.delete(id)
      return next
    })
  const decide = async (ids: string[], status: "qualified" | "not_fit") => {
    setBusy(true)
    try {
      await decideCompanies(wsId, ids, status)
      setPicked(new Set())
      companies.reload()
      onChanged()
    } catch (e) {
      toast.error("Couldn't change it", { description: e instanceof Error ? e.message : undefined })
    } finally {
      setBusy(false)
    }
  }
  const chosenWaiting = chosen.filter((c) => c.status === "review")

  return (
    <section className="space-y-3">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold">Companies ({all.length})</h2>
          <p className="text-sm text-muted-foreground">
            Every company this run took. Open one from its name, pick the columns and rows, then download them.{" "}
            <Link href={`/companies?icp=${run.icpId}`} className="inline-flex items-center gap-1 underline">
              All of this ICP&apos;s companies <ExternalLink className="size-3" aria-hidden />
            </Link>
          </p>
        </div>
        <div className="flex gap-2">
          <ColumnPicker columns={COLUMNS} shown={shown} onToggle={toggle} onReset={reset} />
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button size="sm">
                <Download /> Export CSV <ChevronDown />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuLabel>{chosen.length ? `${chosen.length} selected` : "None selected"}</DropdownMenuLabel>
              <DropdownMenuItem disabled={!chosen.length} onSelect={() => save(chosen, visible)}>
                Selected, these columns
              </DropdownMenuItem>
              <DropdownMenuItem disabled={!chosen.length} onSelect={() => save(chosen, COLUMNS)}>
                Selected, every column
              </DropdownMenuItem>
              <DropdownMenuLabel>
                {tab === "all" ? `All ${all.length}` : `${statusLabel(tab)} (${rows.length})`}
              </DropdownMenuLabel>
              <DropdownMenuItem onSelect={() => save(rows, visible)}>These companies, these columns</DropdownMenuItem>
              <DropdownMenuItem onSelect={() => save(rows, COLUMNS)}>These companies, every column</DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        </div>
      </div>

      <div role="tablist" aria-label="Filter by status" className="flex flex-wrap gap-1.5">
        {TABS.filter((t) => t.value === "all" || count(t.value) > 0).map((t) => (
          <button
            key={t.value}
            type="button"
            role="tab"
            aria-selected={tab === t.value}
            onClick={() => (setTab(t.value), setVisibleRows(PAGE))}
            className={`inline-flex h-8 items-center gap-1.5 rounded-md border px-2.5 text-[13px] transition-colors outline-none focus-visible:ring-[3px] focus-visible:ring-ring/50 ${
              tab === t.value ? "border-data bg-data/10 font-medium" : "text-muted-foreground hover:bg-muted/60 hover:text-foreground"
            }`}
          >
            {t.label} <span className="tabular-nums opacity-70">{count(t.value)}</span>
          </button>
        ))}
      </div>

      {(waiting.length > 0 || chosenWaiting.length > 0) && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-warning/40 bg-warning/10 px-3 py-2 text-sm">
          <span>
            {waiting.length} under your approval threshold
            {chosenWaiting.length > 0 && `, ${chosenWaiting.length} of them selected`}.
          </span>
          <ManagerOnly runner>
            <Button
              size="sm"
              variant="outline"
              disabled={busy}
              onClick={() => void decide((chosenWaiting.length ? chosenWaiting : waiting).map((c) => c.id), "qualified")}
            >
              Approve {chosenWaiting.length ? chosenWaiting.length : `all ${waiting.length}`}
            </Button>
          </ManagerOnly>
          <ManagerOnly runner>
            <Button
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => void decide((chosenWaiting.length ? chosenWaiting : waiting).map((c) => c.id), "not_fit")}
            >
              Reject {chosenWaiting.length ? chosenWaiting.length : "all"}
            </Button>
          </ManagerOnly>
        </div>
      )}

      <div className="overflow-x-auto rounded-lg border">
        <Table className="text-[13px]">
          <TableHeader>
            <TableRow>
              <TableHead className="w-10">
                <Checkbox
                  aria-label="Select the companies shown"
                  checked={onPage ? true : shownRows.some((c) => picked.has(c.id)) ? "indeterminate" : false}
                  onCheckedChange={(v) =>
                    setPicked((p) => {
                      const next = new Set(p)
                      for (const c of shownRows) {
                        if (v === true) next.add(c.id)
                        else next.delete(c.id)
                      }
                      return next
                    })
                  }
                />
              </TableHead>
              {visible.map((c) => (
                <TableHead key={c.key} className={`whitespace-nowrap ${c.className ?? ""}`}>
                  {c.label}
                </TableHead>
              ))}
              <TableHead className="w-10" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {shownRows.map((c) => (
              <TableRow key={c.id} data-state={picked.has(c.id) ? "selected" : undefined}>
                <TableCell>
                  <Checkbox aria-label={`Select ${c.name}`} checked={picked.has(c.id)} onCheckedChange={(v) => toggleRow(c.id, v === true)} />
                </TableCell>
                {visible.map((col) => (
                  <TableCell key={col.key} className={col.className}>
                    {col.cell(c)}
                  </TableCell>
                ))}
                <TableCell>
                  <Link href={`/companies/${c.id}`} aria-label={`Open ${c.name}`} title="Open this company" className="text-muted-foreground hover:text-foreground">
                    <ExternalLink className="size-3.5" />
                  </Link>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      {rows.length > shownRows.length && (
        <div className="flex items-center justify-center gap-3 text-sm text-muted-foreground">
          <span className="tabular-nums">
            Showing {shownRows.length} of {rows.length}
          </span>
          <Button size="sm" variant="outline" onClick={() => setVisibleRows((n) => n + PAGE)}>
            Show {Math.min(PAGE, rows.length - shownRows.length)} more
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setVisibleRows(rows.length)}>
            Show all
          </Button>
        </div>
      )}
    </section>
  )
}
