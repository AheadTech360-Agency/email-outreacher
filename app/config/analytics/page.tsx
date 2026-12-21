"use client"

// Analytics (specs/005-sending-analytics US1, US4): how every campaign is doing over the last 7, 14 or 30 UTC days,
// and the Master Inbox's tags as counts. Numbers are as of when the page loaded.
import Link from "next/link"
import { Suspense, useState } from "react"
import { useRouter, useSearchParams, usePathname } from "next/navigation"
import { BarChart } from "@/components/config/analytics/bar-chart"
import { RangePicker, dayLabel } from "@/components/config/analytics/range"
import { StatTile } from "@/components/config/analytics/stat-tile"
import { TagsViewPanel } from "@/components/config/analytics/tags-view"
import { CampaignStatusPill } from "@/components/config/campaign-bits"
import { LoadError } from "@/components/config/load-error"
import { Page } from "@/components/config/shell"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type CampaignStatus, type DashboardDays, type DayRange, type Overview, fetchOverview, share, useApi } from "@/lib/config-api"
import { useSession } from "@/lib/config-session"

export default function AnalyticsPage() {
  return (
    <Suspense>
      <Analytics />
    </Suspense>
  )
}

const DAYS: { value: DashboardDays; label: string }[] = [
  { value: 7, label: "7 days" },
  { value: 14, label: "14 days" },
  { value: 30, label: "30 days" },
]

function Analytics() {
  const { workspaceId } = useSession()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const view = params.get("view") === "tags" ? "tags" : "dashboard"
  const [days, setDays] = useState<DashboardDays>(7)
  const [custom, setCustom] = useState<DayRange | null>(null)

  return (
    <Page
      title="Analytics"
      description="How your campaigns are doing. Days are UTC days, today included. Opens and clicks aren't tracked, so they never show here."
      actions={<RangePicker value={days} options={DAYS} onChange={setDays} custom={custom} onCustom={setCustom} />}
    >
      <Tabs value={view} onValueChange={(v) => router.replace(v === "tags" ? `${pathname}?view=tags` : pathname, { scroll: false })} className="mb-5">
        <TabsList>
          <TabsTrigger value="dashboard">Dashboard</TabsTrigger>
          <TabsTrigger value="tags">Tags</TabsTrigger>
        </TabsList>
      </Tabs>
      {workspaceId && (view === "tags" ? <TagsViewPanel workspaceId={workspaceId} days={days} custom={custom} /> : <Dashboard workspaceId={workspaceId} days={days} custom={custom} />)}
    </Page>
  )
}

function Dashboard({ workspaceId, days, custom }: { workspaceId: string; days: DashboardDays; custom: DayRange | null }) {
  const overview = useApi(() => fetchOverview(workspaceId, days, custom), [workspaceId, days, custom?.from, custom?.to])
  if (overview.error && !overview.data) return <LoadError message={overview.error} onRetry={overview.reload} />
  if (!overview.data) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-20 w-full rounded-xl" />
        <Skeleton className="h-[260px] w-full rounded-xl" />
        <Skeleton className="h-40 w-full rounded-xl" />
      </div>
    )
  }
  return <DashboardView data={overview.data} />
}

function DashboardView({ data }: { data: Overview }) {
  const { href } = useSession()
  const t = data.totals
  return (
    <div className="min-w-0 space-y-6">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        <StatTile label="Contacted" value={t.contacted} hint="Leads emailed" />
        <StatTile label="Sent" value={t.sent} hint={t.answeredFromInbox > 0 ? `Plus ${t.answeredFromInbox} answered from the inbox` : "Emails sent"} />
        <StatTile label="Replies" value={t.replied} share={share(t.replied, t.contacted)} hint="Share of contacted" />
        <StatTile label="Interested" value={t.interested} share={share(t.interested, t.replied)} hint="Share of replies" />
        <StatTile label="Bounced" value={t.bounced} share={share(t.bounced, t.sent)} hint="Share of sent" />
      </div>
      <section className="rounded-xl border bg-card px-5 py-4">
        <BarChart
          title="Replies per day"
          categoryLabel="Day"
          categories={data.daily.map((d) => d.day)}
          series={[
            { key: "replied", label: "Replies", values: data.daily.map((d) => d.replied) },
            { key: "interested", label: "Interested", values: data.daily.map((d) => d.interested) },
          ]}
          labelFor={(d) => dayLabel(d)}
          shortLabelFor={(d) => dayLabel(d, true)}
        />
      </section>
      <section aria-labelledby="campaigns-title" className="overflow-hidden rounded-xl border bg-card">
        <h2 id="campaigns-title" className="border-b px-5 py-3.5 text-[14px] font-semibold">
          Campaigns
        </h2>
        {data.campaigns.length === 0 ? (
          <p className="px-5 py-6 text-[13.5px] text-muted-foreground">No campaigns yet. Their numbers show here once they send.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-[13.5px]" aria-label="Campaigns">
              <thead className="bg-muted/50 text-left text-[12.5px] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">Campaign</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Sent</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Replies</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Interested</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Bounced</th>
                  <th scope="col" className="px-5 py-2.5 text-right font-medium">Complete</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule tabular-nums">
                {data.campaigns.map((c) => (
                  <tr key={c.id}>
                    <th scope="row" className="max-w-[280px] truncate px-5 py-3 text-left font-medium">
                      <Link href={href(`/campaigns/${c.id}?tab=analytics`)} className="hover:underline">
                        {c.name}
                      </Link>
                    </th>
                    <td className="px-3 py-3">
                      <CampaignStatusPill status={c.status as CampaignStatus} />
                    </td>
                    <td className="px-3 py-3 text-right">{c.sent.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right">{c.replied.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right">{c.interested.toLocaleString()}</td>
                    <td className="px-3 py-3 text-right">
                      {c.channel === "email" ? (
                        <>
                          {c.bounced.toLocaleString()} <span className="text-[12px] text-muted-foreground">{share(c.bounced, c.sent)}</span>
                        </>
                      ) : (
                        <span className="text-muted-foreground" title="LinkedIn and Instagram messages don't bounce">n/a</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right">{share(c.finished, c.enrolled)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  )
}
