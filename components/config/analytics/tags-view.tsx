"use client"

// The Tags view (specs/005-sending-analytics US4): conversations by tag for the range, overall and per campaign, split
// by who set the tag. Each count opens the Master Inbox filtered to that tag (and campaign).
import Link from "next/link"
import { LoadError } from "@/components/config/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { type AnalyticsTag, type DashboardDays, type DayRange, type TagCount, fetchTagsAnalytics, useApi } from "@/lib/config-api"
import { useSession } from "@/lib/config-session"

const TAG_NAME: Record<AnalyticsTag, string> = {
  interested: "Interested",
  not_interested: "Not interested",
  neutral: "Neutral",
  out_of_office: "Out of office",
  unsubscribe: "Unsubscribe",
}

export function TagsViewPanel({ workspaceId, days, custom }: { workspaceId: string; days: DashboardDays; custom?: DayRange | null }) {
  const view = useApi(() => fetchTagsAnalytics(workspaceId, days, custom), [workspaceId, days, custom?.from, custom?.to])
  if (view.error && !view.data) return <LoadError message={view.error} onRetry={view.reload} />
  if (!view.data) return <Skeleton className="h-64 w-full rounded-xl" />
  return (
    <div className="min-w-0 space-y-5">
      <p className="text-[13px] text-muted-foreground">
        Conversations whose latest answer came in the range, by their tag now. &quot;AI&quot; is a tag set automatically; a person&apos;s tag is never replaced.
      </p>
      <TagTable title="All campaigns" rows={view.data.overall} />
      {view.data.byCampaign.length === 0 ? (
        <p className="rounded-xl border bg-card px-5 py-6 text-[13.5px] text-muted-foreground">No tagged conversations in this range.</p>
      ) : (
        view.data.byCampaign.map((c) => <TagTable key={c.campaignId} title={c.campaign} campaignId={c.campaignId} rows={c.tags} />)
      )}
    </div>
  )
}

function TagTable({ title, rows, campaignId }: { title: string; rows: TagCount[]; campaignId?: string }) {
  const { href } = useSession()
  const link = (tag: AnalyticsTag) => href(`/inbox?view=all&tag=${tag}${campaignId ? `&campaignId=${campaignId}` : ""}`)
  return (
    <section aria-label={title} className="min-w-0 overflow-hidden rounded-xl border bg-card">
      <h3 className="border-b px-5 py-3.5 text-[14px] font-semibold">{title}</h3>
      <div className="overflow-x-auto">
        <table className="w-full min-w-[420px] text-[13.5px]" aria-label={title}>
          <thead className="bg-muted/50 text-left text-[12.5px] text-muted-foreground">
            <tr>
              <th scope="col" className="px-5 py-2.5 font-medium">Tag</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">By a person</th>
              <th scope="col" className="px-3 py-2.5 text-right font-medium">By the AI</th>
              <th scope="col" className="px-5 py-2.5 text-right font-medium">Total</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-rule tabular-nums">
            {rows.map((r) => (
              <tr key={r.tag}>
                <th scope="row" className="px-5 py-2.5 text-left font-medium">{TAG_NAME[r.tag]}</th>
                <td className="px-3 py-2.5 text-right">{r.person}</td>
                <td className="px-3 py-2.5 text-right">{r.ai}</td>
                <td className="px-5 py-2.5 text-right">
                  {r.total > 0 ? (
                    <Link href={link(r.tag)} className="font-medium underline-offset-2 hover:underline" aria-label={`${TAG_NAME[r.tag]} in ${title}: ${r.total}`}>
                      {r.total}
                    </Link>
                  ) : (
                    0
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
