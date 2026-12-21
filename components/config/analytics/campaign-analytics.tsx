"use client"

// A campaign's Analytics tab (specs/005-sending-analytics US2, US3): tiles, daily outcomes, the reply breakdown,
// sends by hour in the campaign's zone, and results by step and by mailbox (then variants and subsequences).
import { useState, type ReactNode } from "react"
import { BarChart } from "@/components/config/analytics/bar-chart"
import { HourChart } from "@/components/config/analytics/hour-chart"
import { RangePicker, dayLabel } from "@/components/config/analytics/range"
import { StatTile } from "@/components/config/analytics/stat-tile"
import { LoadError } from "@/components/config/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { type CampaignAnalytics, type CampaignRange, type DayRange, type VariantResult, fetchCampaignAnalytics, share, useApi } from "@/lib/config-api"

const RANGES: { value: CampaignRange; label: string }[] = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "all", label: "All time" },
]

/** A campaign's Analytics tab. Given `shown`, the campaign page's own range picker drives it and it has none. */
export function CampaignAnalyticsTab({ workspaceId, campaignId, shown }: { workspaceId: string; campaignId: string; shown?: { range: CampaignRange; custom: DayRange | null } }) {
  const [ownRange, setRange] = useState<CampaignRange>("7d")
  const [ownCustom, setCustom] = useState<DayRange | null>(null)
  const range = shown?.range ?? ownRange
  const custom = shown ? shown.custom : ownCustom
  const view = useApi(() => fetchCampaignAnalytics(workspaceId, campaignId, range, custom), [workspaceId, campaignId, range, custom?.from, custom?.to])
  return (
    <div className="min-w-0 space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">Days are UTC days. Opens and clicks aren&apos;t tracked.</p>
        {!shown && <RangePicker value={range} options={RANGES} onChange={setRange} custom={custom} onCustom={setCustom} />}
      </div>
      {view.error && !view.data ? (
        <LoadError message={view.error} onRetry={view.reload} />
      ) : !view.data ? (
        <div className="space-y-4">
          <Skeleton className="h-24 w-full rounded-xl" />
          <Skeleton className="h-[260px] w-full rounded-xl" />
        </div>
      ) : (
        <CampaignAnalyticsView data={view.data} />
      )}
    </div>
  )
}

function Section({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section aria-label={title} className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <div className="flex flex-wrap items-baseline justify-between gap-2 border-b px-5 py-3.5">
        <h3 className="text-[14px] font-semibold">{title}</h3>
        {note && <p className="text-[12.5px] text-muted-foreground">{note}</p>}
      </div>
      {children}
    </section>
  )
}

export function Table({ label, head, rows }: { label: string; head: string[]; rows: ReactNode[][] }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-[13.5px]" aria-label={label}>
        <thead className="bg-muted/50 text-left text-[12.5px] text-muted-foreground">
          <tr>
            {head.map((h, i) => (
              <th key={h} scope="col" className={i === 0 ? "px-5 py-2.5 font-medium" : "px-3 py-2.5 text-right font-medium last:pr-5"}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-rule tabular-nums">
          {rows.map((cells, r) => (
            <tr key={r}>
              {cells.map((cell, i) =>
                i === 0 ? (
                  <th key={i} scope="row" className="px-5 py-2.5 text-left font-medium">
                    {cell}
                  </th>
                ) : (
                  <td key={i} className="px-3 py-2.5 text-right last:pr-5">
                    {cell}
                  </td>
                ),
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function CampaignAnalyticsView({ data }: { data: CampaignAnalytics }) {
  const t = data.totals
  const email = data.campaign.channel === "email"
  const b = data.replyBreakdown
  return (
    <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        <StatTile label="Enrolled" value={t.enrolled} hint="Leads in it" />
        <StatTile label="Contacted" value={t.contacted} hint="Leads emailed" />
        <StatTile label="Sent" value={t.sent} hint={t.answeredFromInbox > 0 ? `Plus ${t.answeredFromInbox} answered from the inbox` : undefined} />
        {email && <StatTile label="Delivered" value={t.delivered} />}
        {email && <StatTile label="Bounced" value={t.bounced} share={share(t.bounced, t.sent)} hint="Share of sent" />}
        <StatTile label="Unsubscribed" value={t.unsubscribed} />
        <StatTile label="Replied" value={t.replied} share={share(t.replied, t.contacted)} hint="Share of contacted" />
        <StatTile label="Interested" value={t.interested} share={share(t.interested, t.replied)} hint="Share of replies" />
        <StatTile label="Not interested" value={t.notInterested} share={share(t.notInterested, t.replied)} hint="Share of replies" />
        <StatTile label="Out of office" value={t.outOfOffice} />
        <StatTile label="Queued" value={t.queued} hint="Active, with an email to come" />
      </div>

      <section className="rounded-xl border bg-card px-5 py-4">
        <BarChart
          title="Daily outcomes"
          categoryLabel="Day"
          categories={data.daily.map((d) => d.day)}
          series={[
            { key: "sent", label: "Sent", values: data.daily.map((d) => d.sent) },
            { key: "replied", label: "Replied", values: data.daily.map((d) => d.replied) },
            ...(email ? [{ key: "bounced", label: "Bounced", values: data.daily.map((d) => d.bounced) }] : []),
            { key: "unsubscribed", label: "Unsubscribed", values: data.daily.map((d) => d.unsubscribed) },
          ]}
          labelFor={(d) => dayLabel(d)}
          shortLabelFor={(d) => dayLabel(d, true)}
        />
      </section>

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)] [&>*]:min-w-0">
        <Section title="Replies by tag" note="Out of office isn't counted as a reply">
          <dl className="divide-y divide-rule px-5 text-[13.5px]">
            {[
              ["Interested", b.interested],
              ["Not interested", b.notInterested],
              ["Neutral", b.neutral],
              ["Untagged", b.untagged],
              ["Out of office", b.outOfOffice],
            ].map(([label, n]) => (
              <div key={label} className="flex items-center justify-between py-2.5">
                <dt className="text-muted-foreground">{label}</dt>
                <dd className="font-medium tabular-nums">{n}</dd>
              </div>
            ))}
          </dl>
        </Section>
        {email && (
          <section className="rounded-xl border bg-card px-5 py-4">
            <HourChart hours={data.hours} timezone={data.campaign.timezone} />
          </section>
        )}
      </div>

      <Section title="By step" note="A reply counts for the email it answers, or the last one sent before it">
        <Table
          label="By step"
          head={["Step", "Sent", ...(email ? ["Delivered", "Bounced"] : []), "Replies", "Reply rate"]}
          rows={data.steps.map((s) => [
            s.label,
            s.sent,
            ...(email ? [s.delivered, s.bounced] : []),
            s.replied,
            share(s.replied, email ? s.delivered : s.sent),
          ])}
        />
      </Section>

      {data.variants.map((v) => (
        <Section key={v.step} title={`Email ${v.step}: ${v.rows.map((r) => r.letter).join(" vs ")}`} note="A reply counts for the variant of the email it answers">
          <Table
            label={`Email ${v.step}: ${v.rows.map((r) => r.letter).join(" vs ")}`}
            head={["Variant", "Sent", "Delivered", "Replies", "Reply rate", "Interested", "Interested rate"]}
            rows={v.rows.map((r) => [
              <VariantName key="name" row={r} best={best(v.rows) === r.letter} />,
              r.sent,
              r.delivered,
              r.replied,
              share(r.replied, r.delivered),
              r.interested,
              share(r.interested, r.replied),
            ])}
          />
        </Section>
      ))}

      {data.subsequences.length > 0 && (
        <Section title="Subsequences" note="Replies after start leave out the reply that started it">
          <Table
            label="Subsequences"
            head={["Subsequence", "Started", "In progress", "Finished", "Stopped", "Emails sent", "Replies after start"]}
            rows={data.subsequences.map((x) => [
              x.name,
              x.started,
              x.active,
              x.completed,
              stoppedText(x.stopped),
              x.sent,
              x.repliedAfter,
            ])}
          />
        </Section>
      )}

      {email && (
        <Section title="By mailbox">
          {data.mailboxes.length === 0 ? (
            <p className="px-5 py-5 text-[13.5px] text-muted-foreground">Nothing sent in this range.</p>
          ) : (
            <Table
              label="By mailbox"
              head={["Mailbox", "Provider", "Sent", "Bounced", "Bounce rate", "Replies"]}
              rows={data.mailboxes.map((m) => [m.email, m.provider, m.sent, m.bounced, share(m.bounced, m.sent), m.replied])}
            />
          )}
        </Section>
      )}
    </>
  )
}

/** The variant with the best reply rate, when one clearly leads (something delivered, no tie). */
function best(rows: VariantResult[]): string | null {
  const rated = rows.filter((r) => r.delivered > 0).map((r) => ({ letter: r.letter, rate: r.replied / r.delivered }))
  if (rated.length < 2) return null
  const top = Math.max(...rated.map((r) => r.rate))
  const leaders = rated.filter((r) => r.rate === top)
  return top > 0 && leaders.length === 1 ? leaders[0].letter : null
}

function VariantName({ row, best }: { row: VariantResult; best: boolean }) {
  return (
    <span className="flex flex-wrap items-center gap-1.5">
      {row.letter}
      {row.paused && <span className="rounded-md bg-muted px-1.5 py-0.5 text-[11.5px] font-medium text-muted-foreground">Paused</span>}
      {best && <span className="rounded-md bg-pill-positive px-1.5 py-0.5 text-[11.5px] font-medium text-pill-positive-ink">Best reply rate</span>}
    </span>
  )
}

const STOP_REASON: Record<string, string> = {
  replied: "replied",
  unsubscribed: "unsubscribed",
  bounced: "bounced",
  do_not_contact: "on the blacklist",
  bounce_list: "on the bounce list",
  mailbox_removed: "mailbox removed",
  failed: "couldn't send",
}

function stoppedText(stopped: Record<string, number>): string {
  const parts = Object.entries(stopped).map(([reason, n]) => `${n} ${STOP_REASON[reason] ?? reason.replaceAll("_", " ")}`)
  return parts.length ? parts.join(", ") : "0"
}
