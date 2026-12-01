"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Briefcase, Camera, Mail, Plus } from "lucide-react"
import { CampaignStatusPill, DryRunBanner } from "@/components/config/campaign-bits"
import { LoadError } from "@/components/config/load-error"
import { Page } from "@/components/config/shell"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type Channel, canManage, fetchCampaigns, fetchSendingStatus, share, useApi } from "@/lib/config-api"
import { useSession } from "@/lib/config-session"

export default function CampaignsPage() {
  const { workspaceId, me, href } = useSession()
  const router = useRouter()
  const manager = canManage(me?.role)
  const campaigns = useApi(() => (workspaceId ? fetchCampaigns(workspaceId) : Promise.resolve([])), [workspaceId])
  const status = useApi(fetchSendingStatus, [])
  const [channel, setChannel] = useState<"all" | Channel>("all")
  const all = campaigns.data ?? []
  const list = channel === "all" ? all : all.filter((c) => c.channel === channel)
  const newHref = href(channel === "all" || channel === "email" ? "/campaigns/new" : `/campaigns/new?channel=${channel}`)

  return (
    <Page
      title="Campaigns"
      description="Email, LinkedIn and Instagram campaigns. Every ICP has its email campaign, made for you as a draft. Each campaign reaches the leads in it from your connected accounts, inside its sending window."
      actions={
        manager && (
          <Button asChild>
            <Link href={newHref}>
              <Plus /> New campaign
            </Link>
          </Button>
        )
      }
    >
      <DryRunBanner live={status.data?.live} />
      {channel !== "email" && channel !== "all" && <DryRunBanner live={status.data?.socialLive} social={channel} />}
      <Tabs value={channel} onValueChange={(v) => setChannel(v as "all" | Channel)} className="mb-4">
        <TabsList>
          <TabsTrigger value="all">All</TabsTrigger>
          <TabsTrigger value="email">
            <Mail /> Email
          </TabsTrigger>
          <TabsTrigger value="linkedin">
            <Briefcase /> LinkedIn
          </TabsTrigger>
          <TabsTrigger value="instagram">
            <Camera /> Instagram
          </TabsTrigger>
        </TabsList>
      </Tabs>
      {campaigns.error && !campaigns.data ? (
        <LoadError message={campaigns.error} onRetry={campaigns.reload} />
      ) : !campaigns.data ? (
        <div className="space-y-3">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-16 w-full rounded-xl" />
          ))}
        </div>
      ) : list.length === 0 ? (
        <section className="rounded-xl border bg-card px-6 py-14 text-center">
          <h2 className="text-[17px] font-semibold">{channel === "all" ? "No campaigns yet" : `No ${CHANNEL_NAME[channel]} campaigns yet`}</h2>
          <p className="mx-auto mt-1.5 max-w-[50ch] text-[13.5px] text-muted-foreground">
            {channel === "linkedin"
              ? "A LinkedIn campaign sends a connection request, then messages once they accept, from your connected LinkedIn accounts. Coldbrew writes each one with your LinkedIn prompts."
              : channel === "instagram"
                ? "An Instagram campaign sends direct messages from your connected Instagram accounts. Coldbrew writes each one with your Instagram prompt."
                : "A campaign is the emails a lead gets and when: the first one Coldbrew wrote for them, then the follow-ups. Start one, check it in dry run, then add leads."}
          </p>
          {manager && (
            <Button asChild className="mt-6">
              <Link href={newHref}>
                <Plus /> New campaign
              </Link>
            </Button>
          )}
        </section>
      ) : (
        <div className="overflow-hidden rounded-xl border bg-card">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-[13.5px]" aria-label="Campaigns">
              <thead className="border-b bg-muted/50 text-left text-[12.5px] text-muted-foreground">
                <tr>
                  <th scope="col" className="px-5 py-2.5 font-medium">Campaign</th>
                  <th scope="col" className="px-3 py-2.5 font-medium">Status</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Steps</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Mailboxes</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Daily limit</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Sends</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Replies</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Bounce rate</th>
                  <th scope="col" className="px-3 py-2.5 text-right font-medium">Complete</th>
                  <th scope="col" className="px-5 py-2.5 font-medium">Created by</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-rule tabular-nums">
                {list.map((c) => {
                  const a = c.analytics ?? { sent: 0, replied: 0, bounced: 0, enrolled: 0, finished: 0 }
                  const email = c.channel === "email"
                  const bounceRate = share(a.bounced, a.sent)
                  return (
                    <tr key={c.id} onClick={() => router.push(href(`/campaigns/${c.id}`))} className="cursor-pointer transition-colors hover:bg-muted/40">
                      <th scope="row" className="max-w-[300px] px-5 py-3 text-left font-normal">
                        <Link href={href(`/campaigns/${c.id}`)} onClick={(e) => e.stopPropagation()} className="block truncate text-[14px] font-medium hover:underline">
                          {c.name}
                        </Link>
                        <span className="block truncate text-[12.5px] text-muted-foreground">
                          {CHANNEL_NAME[c.channel]}
                          {c.icpId ? ", ICP campaign" : ""}
                          {c.stats.dryRuns > 0 && `, ${c.stats.dryRuns} logged in dry run`}
                        </span>
                      </th>
                      <td className="px-3 py-3">
                        <span className="flex flex-wrap items-center gap-1.5">
                          <CampaignStatusPill status={c.status} />
                          {c.attentionCount > 0 && (
                            <span className="rounded-md bg-pill-warning px-1.5 py-0.5 text-[11.5px] font-medium text-pill-warning-ink">
                              {c.attentionCount} need{c.attentionCount === 1 ? "s" : ""} attention
                            </span>
                          )}
                        </span>
                      </td>
                      <td className="px-3 py-3 text-right">{c.steps.length}</td>
                      <td className="px-3 py-3 text-right">{email ? c.mailboxCount : <span className="text-muted-foreground">n/a</span>}</td>
                      <td className="px-3 py-3 text-right">{c.rules.dailyLimit ?? <span className="text-muted-foreground">None</span>}</td>
                      <td className="px-3 py-3 text-right">{a.sent.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right">{a.replied.toLocaleString()}</td>
                      <td className="px-3 py-3 text-right">
                        {email ? (
                          <span className={a.sent >= 20 && a.bounced / a.sent > 0.03 ? "text-negative" : undefined}>{bounceRate}</span>
                        ) : (
                          <span className="text-muted-foreground" title="LinkedIn and Instagram messages don't bounce">n/a</span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right">{share(a.finished, a.enrolled)}</td>
                      <td className="max-w-[160px] truncate px-5 py-3">{c.createdBy ?? <span className="text-muted-foreground">Coldbrew (ICP)</span>}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </Page>
  )
}

const CHANNEL_NAME: Record<Channel, string> = { email: "Email", linkedin: "LinkedIn", instagram: "Instagram" }
