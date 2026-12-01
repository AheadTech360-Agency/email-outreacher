"use client"

// One mailbox's side panel (specs/006-mailbox-panel): capacity today, sending activity, campaign outcomes, failed
// sends and the campaigns using it; for a warming mailbox, its warm-up. Everyone can open it; Management and admins
// also get the mailbox's actions, which do exactly what the list's menu does.
import Link from "next/link"
import { useRef } from "react"
import { AlertTriangle, ArrowLeftRight, Flame, Pause, Pencil, Play, PlugZap, Tag, Trash2 } from "lucide-react"
import { BarChart } from "@/components/config/analytics/bar-chart"
import { dayLabel } from "@/components/config/analytics/range"
import { StatTile } from "@/components/config/analytics/stat-tile"
import { LoadError } from "@/components/config/load-error"
import { TagChips } from "@/components/config/mailbox-tags"
import { SenderStatusPill } from "@/components/config/sender-status"
import { Button } from "@/components/ui/button"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type MailboxPanel as Panel, type Sender, fetchMailboxPanel, share, useApi } from "@/lib/config-api"
import { providerOf } from "@/lib/config-providers"
import { useSession } from "@/lib/config-session"
import { WarmupTab } from "@/components/config/mailbox-warmup"

export interface PanelActions {
  edit: () => void
  tags: () => void
  test: () => void
  pause: () => void
  move: () => void
  remove: () => void
  /** Keep a sending mailbox warming while it sends (specs/007-warm-while-sending). */
  warm: (on: boolean) => void
}

const at = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

export function MailboxPanel({ wsId, sender, version, actions, busy, onClose }: {
  wsId: string
  sender: Sender
  /** Bumped by the page after an action, so the panel reloads. */
  version: number
  /** Only for Management and admins. */
  actions: PanelActions | null
  busy: boolean
  onClose: () => void
}) {
  const panel = useApi(() => fetchMailboxPanel(wsId, sender.id), [wsId, sender.id, version])
  const warming = sender.pool === "warming"
  // Where focus was when the panel opened (the row's button), to go back to on close (FR-001). The page unmounts the
  // panel on close, so the dialog's own focus return doesn't get the chance.
  const opener = useRef<HTMLElement | null>(typeof document === "undefined" ? null : (document.activeElement as HTMLElement | null))
  const close = () => {
    const back = opener.current
    onClose()
    if (back && back !== document.body) setTimeout(() => back.focus(), 0)
  }

  return (
    <Sheet open onOpenChange={(open) => !open && close()}>
      <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-2xl!">
        <SheetHeader className="border-b px-6 py-5">
          <SheetTitle className="truncate text-[17px]">{sender.fromEmail}</SheetTitle>
          <SheetDescription>
            {[sender.fromName || sender.personaName, providerOf(sender.provider).name, sender.label].filter(Boolean).join(", ") || "Mailbox"}
          </SheetDescription>
          <div className="flex flex-wrap items-center gap-2 pt-1">
            <SenderStatusPill status={sender.status} />
            <span className="rounded-full border px-2 py-0.5 text-[12px] text-muted-foreground">{warming ? "Warming pool" : "Sending pool"}</span>
            <TagChips tags={sender.tags ?? []} />
          </div>
          {!warming && (
            <label className="flex items-center gap-2.5 pt-1 text-[13px]">
              <Switch
                checked={sender.warmWhileSending}
                disabled={!actions}
                onCheckedChange={(on) => actions?.warm(on)}
                aria-label="Keep warming while sending"
              />
              <span>
                Keep warming while sending
                {!actions && <span className="text-muted-foreground"> (Management or an admin can change it)</span>}
              </span>
            </label>
          )}
          {sender.status === "failed" && sender.lastError && (
            <p role="alert" className="mt-2 flex gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-[13px] leading-5 break-words">
              <AlertTriangle className="mt-0.5 size-4 flex-none text-destructive" aria-hidden />
              <span>
                <span className="font-medium">Last connection check failed: </span>
                {sender.lastError}
              </span>
            </p>
          )}
          {actions && (
            <div className="flex flex-wrap gap-2 pt-2" aria-label="Mailbox actions" role="group">
              <Button size="sm" variant="outline" onClick={actions.edit}>
                <Pencil /> Edit
              </Button>
              <Button size="sm" variant="outline" onClick={actions.tags}>
                <Tag /> Edit tags
              </Button>
              <Button size="sm" variant="outline" onClick={actions.test} disabled={busy}>
                <PlugZap /> Test connection
              </Button>
              <Button size="sm" variant="outline" onClick={actions.pause}>
                {sender.status === "paused" ? <Play /> : <Pause />} {sender.status === "paused" ? "Resume" : "Pause"}
              </Button>
              <Button size="sm" variant="outline" onClick={actions.move}>
                {warming ? <ArrowLeftRight /> : <Flame />} {warming ? "Move to sending" : "Move to warming"}
              </Button>
              <Button size="sm" variant="outline" className="text-destructive" onClick={actions.remove}>
                <Trash2 /> Delete
              </Button>
            </div>
          )}
        </SheetHeader>

        <div className="flex-1 overflow-y-auto px-6 py-5">
          {panel.error && !panel.data ? (
            <LoadError message={panel.error} onRetry={panel.reload} />
          ) : !panel.data ? (
            <div className="space-y-3" aria-label="Loading">
              {[0, 1, 2, 3].map((i) => (
                <Skeleton key={i} className="h-16 w-full" />
              ))}
            </div>
          ) : panel.data.warmup ? (
            <Tabs defaultValue={warming ? "warmup" : "overview"}>
              <TabsList>
                {warming && <TabsTrigger value="warmup">Warm-up</TabsTrigger>}
                <TabsTrigger value="overview">Overview</TabsTrigger>
                {!warming && <TabsTrigger value="warmup">Warm-up</TabsTrigger>}
              </TabsList>
              <TabsContent value="warmup" className="pt-4">
                <WarmupTab warmup={panel.data.warmup} />
              </TabsContent>
              <TabsContent value="overview" className="pt-4">
                <Overview data={panel.data} />
              </TabsContent>
            </Tabs>
          ) : (
            <Overview data={panel.data} />
          )}
        </div>
      </SheetContent>
    </Sheet>
  )
}

function Section({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="space-y-3">
      <h3 className="text-[14px] font-semibold">{title}</h3>
      {children}
    </section>
  )
}

function Overview({ data }: { data: Panel }) {
  const { href } = useSession()
  const { capacity, activity, outcomes, failures, campaigns } = data
  const o = outcomes
  const rows: [string, number, string][] = [
    ["Sent", o.sent, ""],
    ["Contacted", o.contacted, "leads emailed"],
    ["First contacts", o.firstContacts, "first email in these 30 days"],
    ["Replied", o.replied, share(o.replied, o.contacted)],
    ["Interested", o.interested, share(o.interested, o.replied)],
    ["Out of office", o.outOfOffice, share(o.outOfOffice, o.contacted)],
    ["Bounced", o.bounced, share(o.bounced, o.sent)],
    ["Unsubscribed", o.unsubscribed, share(o.unsubscribed, o.contacted)],
  ]
  return (
    <div className="space-y-7">
      <Section title="Capacity today">
        {capacity.pool === "sending" && capacity.warmup ? (
          <div className="space-y-2.5 rounded-xl border px-4 py-3.5" aria-label="Capacity lines" role="group">
            {(
              [
                ["Warm-up", capacity.warmup.sent, capacity.warmup.target],
                ["Campaigns", capacity.used, capacity.limit],
                ["Total", capacity.used + capacity.warmup.sent, capacity.limit + capacity.warmup.target],
              ] as [string, number, number][]
            ).map(([label, value, max]) => (
              <div key={label}>
                <p className="flex items-baseline justify-between gap-3 text-[13.5px]">
                  <span className={label === "Total" ? "font-semibold" : "text-muted-foreground"}>{label}</span>
                  <span className="font-medium tabular-nums">{`${value} of ${max}`}</span>
                </p>
                <Bar value={value} max={max} />
              </div>
            ))}
            <p className="text-[12.5px] text-muted-foreground">Resets at 00:00 UTC. Warm-up and campaign emails count against their own limits, never each other&apos;s.</p>
          </div>
        ) : capacity.pool === "sending" ? (
          <div className="rounded-xl border px-4 py-3.5">
            <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
              <span className="text-[18px] font-semibold tabular-nums">{`${capacity.used} of ${capacity.limit} sent today`}</span>
              <span className="text-[13px] text-muted-foreground tabular-nums">{capacity.full ? "Full" : `${capacity.left} left`}</span>
            </p>
            <Bar value={capacity.used} max={capacity.limit} />
            <p className="mt-2 text-[12.5px] text-muted-foreground">Resets at 00:00 UTC</p>
            <p className="text-[12.5px] text-muted-foreground">Counts every email the daily limit counts, answers from the Master Inbox included.</p>
          </div>
        ) : (
          <div className="rounded-xl border px-4 py-3.5">
            <p className="text-[18px] font-semibold tabular-nums">{`${capacity.sent} of ${capacity.target} warm-up emails today`}</p>
            <Bar value={capacity.sent} max={Math.max(1, capacity.target)} />
            <p className="mt-2 text-[12.5px] text-muted-foreground">Resets at 00:00 UTC</p>
          </div>
        )}
      </Section>

      <Section title="Sending activity">
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <StatTile label="Today" value={activity.today} />
          <StatTile label="Yesterday" value={activity.yesterday} />
          <StatTile label="Last 7 days" value={activity.last7} />
          <StatTile label="Last 30 days" value={activity.last30} />
        </div>
        {activity.last30 === 0 ? (
          <p className="rounded-xl border border-dashed px-4 py-6 text-center text-[13px] text-muted-foreground">No campaign emails from this mailbox in the last 30 days.</p>
        ) : (
          <BarChart
            title="Sent per day, 30 days"
            categoryLabel="Day"
            categories={activity.daily.map((d) => d.day)}
            series={[
              { key: "sent", label: "Sent", values: activity.daily.map((d) => d.sent) },
              { key: "bounced", label: "Bounced", values: activity.daily.map((d) => d.bounced) },
            ]}
            labelFor={(d) => dayLabel(d)}
            shortLabelFor={(d) => dayLabel(d, true)}
          />
        )}
      </Section>

      <Section title="Campaign outcomes, 30 days">
        <table className="w-full text-[13.5px]" aria-label="Campaign outcomes, 30 days">
          <tbody className="divide-y">
            {rows.map(([label, value, note]) => (
              <tr key={label}>
                <th scope="row" className="py-2 text-left font-normal text-muted-foreground">
                  {label}
                </th>
                <td className="py-2 text-right font-medium tabular-nums">{value.toLocaleString()}</td>
                <td className="w-40 py-2 pl-4 text-right text-[12.5px] text-muted-foreground tabular-nums">{note}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[12px] text-muted-foreground">Replied, Out of office and Unsubscribed are shares of contacted leads; Interested of replies; Bounced of sent.</p>
      </Section>

      <Section title="Failed sends">
        {failures.count30d === 0 ? (
          <p className="text-[13px] text-muted-foreground">No failed sends in the last 30 days.</p>
        ) : (
          <div className="space-y-3">
            <p className="text-[13.5px]">
              <span className="font-medium">{failures.count30d === 1 ? "1 failed send attempt" : `${failures.count30d} failed send attempts`}</span> in the last 30 days.
              Latest {at(failures.recent[0].at)}:
            </p>
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-[13px] leading-5 break-words" aria-label="Latest error">
              {failures.recent[0].error}
            </p>
            <ul className="divide-y rounded-xl border" aria-label="Recent failed sends">
              {failures.recent.map((f, i) => (
                <li key={i} className="px-4 py-2.5 text-[13px]">
                  <p className="text-muted-foreground">
                    {at(f.at)}, {f.campaignName ?? "(deleted campaign)"}
                    {f.leadEmail ? `, ${f.leadName ? `${f.leadName} <${f.leadEmail}>` : f.leadEmail}` : ""}
                  </p>
                  <p className="break-words">{f.error}</p>
                </li>
              ))}
            </ul>
          </div>
        )}
      </Section>

      <Section title="Campaigns using it">
        {campaigns.length === 0 ? (
          <p className="text-[13px] text-muted-foreground">No campaign sent from it in the last 30 days, and none has leads waiting on it.</p>
        ) : (
          <ul className="divide-y rounded-xl border" aria-label="Campaigns using it">
            {campaigns.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-[13.5px]">
                <Link href={href(`/campaigns/${c.id}`)} className="font-medium underline-offset-4 hover:underline">
                  {c.name}
                </Link>
                <span className="text-[12.5px] text-muted-foreground tabular-nums">
                  {c.status}, {c.sent30d} sent in 30 days, {c.waiting} waiting
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  )
}

export function Bar({ value, max }: { value: number; max: number }) {
  return (
    <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-track" aria-hidden>
      <div className="h-full rounded-full bg-data" style={{ width: `${Math.min(1, value / Math.max(1, max)) * 100}%` }} />
    </div>
  )
}
