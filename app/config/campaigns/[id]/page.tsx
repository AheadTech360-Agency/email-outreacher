"use client"

import { useParams, useRouter, useSearchParams } from "next/navigation"
import { Suspense, useState } from "react"
import { Archive, Eye, MoreHorizontal, Pause, Play, Square, Trash2, UserPlus } from "lucide-react"
import { toast } from "sonner"
import { ActivityFeed } from "@/components/config/activity-feed"
import { AddLeadsDialog } from "@/components/config/add-leads-dialog"
import { CampaignStatusPill, DryRunBanner, EnrollmentStatusPill, rate } from "@/components/config/campaign-bits"
import { AttentionList } from "@/components/config/attention-list"
import { CampaignAnalyticsTab } from "@/components/config/analytics/campaign-analytics"
import { RangePicker, presetRange } from "@/components/config/analytics/range"
import { CampaignEditor, stepLabel } from "@/components/config/campaign-editor"
import { LoadError } from "@/components/config/load-error"
import { Subsequences } from "@/components/config/subsequences"
import { PreviewDialog } from "@/components/config/preview-dialog"
import { Pager } from "@/components/pager"
import { Page } from "@/components/config/shell"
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
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/dropdown-menu"
import { Skeleton } from "@/components/ui/skeleton"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import {
  type CampaignRange,
  type CampaignStatus,
  type DayRange,
  type Channel,
  type Enrollment,
  type Step,
  actOnEnrollment,
  canManage,
  deleteCampaign,
  editCampaign,
  setVariantPaused,
  errorText,
  fetchActivity,
  fetchCampaignAnalytics,
  fetchCampaign,
  fetchEnrollments,
  fetchSendingStatus,
  setCampaignStatus,
  useApi,
} from "@/lib/config-api"
import { useSession } from "@/lib/config-session"
import { cn } from "@/lib/utils"

const PAGE_RANGES: { value: CampaignRange; label: string }[] = [
  { value: "all", label: "All time" },
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
]
const dayText = (day: string) => new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric", timeZone: "UTC" })

const when = (iso: string | null) => (iso ? new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }) : "")

export default function CampaignPage() {
  return (
    <Suspense>
      <Campaign />
    </Suspense>
  )
}

function Campaign() {
  const { id } = useParams<{ id: string }>()
  const params = useSearchParams()
  const { workspaceId, me, href } = useSession()
  const router = useRouter()
  const manager = canManage(me?.role)
  const campaign = useApi(() => (workspaceId ? fetchCampaign(workspaceId, id) : Promise.resolve(null)), [workspaceId, id])
  const [page, setPage] = useState(1)
  const [pageSize, setPageSize] = useState(50)
  const enrollments = useApi(() => (workspaceId ? fetchEnrollments(workspaceId, id, page, pageSize) : Promise.resolve([])), [workspaceId, id, page, pageSize])
  // One range for the whole page: the numbers on top, Activity and Analytics. "All time" keeps the lifetime numbers.
  const [range, setRange] = useState<CampaignRange>("all")
  const [custom, setCustom] = useState<DayRange | null>(null)
  const days = custom ?? presetRange(range)
  const ranged = useApi(() => (workspaceId && days ? fetchCampaignAnalytics(workspaceId, id, range, custom) : Promise.resolve(null)), [workspaceId, id, range, custom?.from, custom?.to])
  const activity = useApi(() => (workspaceId ? fetchActivity(workspaceId, { campaignId: id, range: days }) : Promise.resolve([])), [workspaceId, id, days?.from, days?.to])
  const status = useApi(fetchSendingStatus, [])
  const [adding, setAdding] = useState(false)
  const [confirm, setConfirm] = useState<"delete" | "archive" | null>(null)
  const [tab, setTab] = useState<string | null>(params.get("tab")) // ?tab=analytics from the Analytics page

  const c = campaign.data
  if (campaign.error && !c) return <Page title="Campaign"><LoadError message={campaign.error} onRetry={campaign.reload} /></Page>
  if (!c || !workspaceId)
    return (
      <Page title="Campaign">
        <Skeleton className="h-40 w-full rounded-xl" />
      </Page>
    )

  const s = c.stats
  const shownTab = tab ?? (s.leads ? "leads" : "emails")
  const needsFirstEmail = c.steps.some((step) => (step.subject + step.body).includes("email1"))
  const social = c.channel === "email" ? undefined : c.channel
  const network = c.channel === "linkedin" ? "LinkedIn" : "Instagram"
  const live = social ? status.data?.socialLive : status.data?.live
  const changeStatus = async (next: CampaignStatus) => {
    try {
      const updated = await setCampaignStatus(workspaceId, c.id, next)
      campaign.setData(updated)
      toast.success(next === "active" ? (live ? `Running: ${social ? "steps" : "emails"} go out inside its window` : `Running in dry run: ${social ? "steps" : "emails"} are logged, not sent`) : next === "paused" ? "Paused: nothing more goes out until you resume it" : "Archived")
    } catch (e) {
      toast.error("Couldn't change it", { description: errorText(e) })
    }
  }
  const refresh = () => (campaign.reload(), enrollments.reload(), activity.reload())

  return (
    <Page
      title={c.name}
      description={[social ? `A ${network} campaign.` : "", c.icpId ? `The campaign for the ${c.icpName ?? "ICP"} ICP. Every ICP keeps one: archive it to stop it.` : ""].filter(Boolean).join(" ") || undefined}
      actions={
        manager && (
          <>
            <CampaignStatusPill status={c.status} />
            {c.status !== "archived" && (
              <Button variant="outline" onClick={() => setAdding(true)}>
                <UserPlus /> Add leads
              </Button>
            )}
            {(c.status === "draft" || c.status === "paused") && (
              <Button onClick={() => void changeStatus("active")}>
                <Play /> {c.status === "draft" ? "Start" : "Resume"}
              </Button>
            )}
            {c.status === "active" && (
              <Button variant="outline" onClick={() => void changeStatus("paused")}>
                <Pause /> Pause
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" aria-label="More actions">
                  <MoreHorizontal />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end" className="min-w-44">
                {c.status !== "archived" && (
                  <DropdownMenuItem onSelect={() => setConfirm("archive")}>
                    <Archive /> Archive
                  </DropdownMenuItem>
                )}
                {!c.icpId && (
                  <>
                    <DropdownMenuSeparator />
                    <DropdownMenuItem variant="destructive" disabled={s.sent > 0} onSelect={() => setConfirm("delete")}>
                      <Trash2 /> {s.sent > 0 ? "Delete (it has sent)" : "Delete"}
                    </DropdownMenuItem>
                  </>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </>
        )
      }
    >
      <DryRunBanner live={live} social={social} />

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        <p className="text-[13px] text-muted-foreground">
          {days ? `${dayText(days.from)} to ${dayText(days.to)} (UTC days). The numbers, Activity and Analytics show only these days.` : "All time."}
        </p>
        <RangePicker value={range} options={PAGE_RANGES} onChange={setRange} custom={custom} onCustom={setCustom} />
      </div>
      {days ? (
        ranged.error && !ranged.data ? (
          <div className="mb-6"><LoadError message={ranged.error} onRetry={ranged.reload} /></div>
        ) : !ranged.data ? (
          <Skeleton className="mb-6 h-[74px] w-full rounded-xl" />
        ) : (
          <dl className={cn("mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-rule", social ? "sm:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-6")}>
            <Stat label="Contacted" value={ranged.data.totals.contacted} sub="leads emailed" />
            <Stat label="Sent" value={ranged.data.totals.sent} />
            <Stat label="Replied" value={ranged.data.totals.replied} sub={rate(ranged.data.totals.replied, ranged.data.totals.contacted)} />
            {!social && <Stat label="Bounced" value={ranged.data.totals.bounced} sub={rate(ranged.data.totals.bounced, ranged.data.totals.sent)} />}
            {!social && <Stat label="Unsubscribed" value={ranged.data.totals.unsubscribed} sub={rate(ranged.data.totals.unsubscribed, ranged.data.totals.contacted)} />}
            <Stat label="Interested" value={ranged.data.totals.interested} sub={rate(ranged.data.totals.interested, ranged.data.totals.replied)} />
          </dl>
        )
      ) : (
        <dl className={cn("mb-6 grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-rule", social ? "sm:grid-cols-4" : "sm:grid-cols-3 lg:grid-cols-6")}>
          <Stat label="Leads" value={s.leads} sub={`${s.active} in sequence`} />
          <Stat label="Sent" value={s.sent} sub={s.dryRuns ? `${s.dryRuns} in dry run` : s.failed ? `${s.failed} failed` : undefined} />
          <Stat label="Replied" value={s.replies} sub={rate(s.replies, s.leads)} />
          {!social && <Stat label="Bounced" value={s.bounces} sub={rate(s.bounces, s.leads)} />}
          {!social && <Stat label="Unsubscribed" value={s.unsubscribes} sub={rate(s.unsubscribes, s.leads)} />}
          <Stat label="Finished" value={s.completed} sub={s.stopped ? `${s.stopped} stopped` : undefined} />
        </dl>
      )}

      <Tabs value={shownTab} onValueChange={setTab}>
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="leads">Leads</TabsTrigger>
          <TabsTrigger value="emails">{social ? "Steps" : "Emails"}</TabsTrigger>
          <TabsTrigger value="activity">Activity</TabsTrigger>
          <TabsTrigger value="analytics">Analytics</TabsTrigger>
          {!social && <TabsTrigger value="subsequences">Subsequences</TabsTrigger>}
          {!social && <TabsTrigger value="attention">Needs attention{c.attentionCount ? ` (${c.attentionCount})` : ""}</TabsTrigger>}
        </TabsList>

        <TabsContent value="leads" className="mt-4">
          <LeadsTable wsId={workspaceId} rows={enrollments.data} error={enrollments.error} manager={manager} steps={c.steps} channel={c.channel}
                      onChanged={refresh} onAdd={() => setAdding(true)} archived={c.status === "archived"} />
          {s.leads > 25 && (
            <div className="mt-3">
              <Pager page={page} pageSize={pageSize} total={s.leads} onPage={setPage} onPageSize={(n) => (setPageSize(n), setPage(1))} />
            </div>
          )}
        </TabsContent>

        <TabsContent value="emails" className="mt-4">
          <CampaignEditor
            key={c.updatedAt}
            initial={{ name: c.name, channel: c.channel, schedule: c.schedule, steps: c.steps, rules: c.rules, mailboxes: c.mailboxes }}
            variables={(social ? status.data?.socialVariables : status.data?.variables) ?? {}}
            disabled={!manager || c.status === "archived"}
            saveLabel="Save changes"
            capacity={c.capacity}
            locked={c.status === "active"}
            manager={manager}
            onPauseVariant={async (order, letter, paused) => {
              await setVariantPaused(workspaceId, c.id, order, letter, paused)
              toast.success(paused ? `Variant ${letter} paused` : `Variant ${letter} resumed`)
            }}
            onSave={async (input) => {
              const saved = await editCampaign(workspaceId, c.id, input)
              campaign.setData(saved)
              toast.success("Saved", { description: s.leads ? "Leads part-way through get the new text from their next step." : undefined })
            }}
          />
        </TabsContent>

        {!social && (
          <TabsContent value="subsequences" className="mt-4">
            <Subsequences wsId={workspaceId} campaignId={c.id} manager={manager} locked={c.status === "active"} />
          </TabsContent>
        )}

        {!social && (
          <TabsContent value="attention" className="mt-4">
            <AttentionList wsId={workspaceId} campaignId={c.id} />
          </TabsContent>
        )}

        <TabsContent value="analytics" className="mt-4">
          <CampaignAnalyticsTab workspaceId={workspaceId} campaignId={id} shown={{ range, custom }} />
        </TabsContent>

        <TabsContent value="activity" className="mt-4">
          <section className="overflow-hidden rounded-xl border bg-card">
            {activity.error && !activity.data ? (
              <LoadError message={activity.error} onRetry={activity.reload} />
            ) : (
              <ActivityFeed items={activity.data ?? []} showCampaign={false} empty={social ? "Nothing yet. Requests, messages and replies show here as they happen." : "Nothing yet. Sends, replies and bounces show here as they happen."} />
            )}
          </section>
        </TabsContent>
      </Tabs>

      {adding && (
        <AddLeadsDialog wsId={workspaceId} campaignId={c.id} channel={c.channel} icpName={c.icpId ? c.icpName ?? "this ICP" : null} needsFirstEmail={needsFirstEmail} onClose={() => setAdding(false)}
                        onAdded={() => (setAdding(false), refresh(), setTab("leads"))} />
      )}

      <AlertDialog open={!!confirm} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "delete" ? `Delete ${c.name}?` : `Archive ${c.name}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "delete"
                ? "It has sent nothing, so its leads are freed to be added to another campaign."
                : "It stops sending for good and keeps its history. Leads in it won't get anything more from it."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep it</AlertDialogCancel>
            <AlertDialogAction
              variant={confirm === "delete" ? "destructive" : "default"}
              onClick={async () => {
                if (confirm === "archive") return void changeStatus("archived")
                try {
                  await deleteCampaign(workspaceId, c.id)
                  toast.success(`Deleted ${c.name}`)
                  router.push(href("/campaigns"))
                } catch (e) {
                  toast.error("Couldn't delete it", { description: errorText(e) })
                }
              }}
            >
              {confirm === "delete" ? `Delete ${c.name}` : "Archive"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </Page>
  )
}

function Stat({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return (
    <div className="bg-card px-4 py-3.5">
      <dt className="text-[12.5px] text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 flex items-baseline gap-2">
        <span className="text-[22px] leading-7 font-semibold tabular-nums">{value.toLocaleString()}</span>
        {sub && sub !== "—" && <span className="text-[12px] text-muted-foreground tabular-nums">{sub}</span>}
      </dd>
    </div>
  )
}

function LeadsTable({ wsId, rows, error, manager, steps, channel, onChanged, onAdd, archived }: {
  wsId: string
  rows: Enrollment[] | null
  error: string | null
  manager: boolean
  steps: Step[]
  channel: Channel
  onChanged: () => void
  onAdd: () => void
  archived: boolean
}) {
  const [previewing, setPreviewing] = useState<string | null>(null)
  const social = channel !== "email"
  const firstIsInvite = steps[0]?.action === "invite"
  const nextLabel = (order: number) => {
    const i = steps.findIndex((s) => s.stepOrder === order)
    return i < 0 ? `Step ${order}` : stepLabel(channel, steps[i], i, firstIsInvite)
  }
  const act = async (e: Enrollment, action: "pause" | "resume" | "stop") => {
    try {
      await actOnEnrollment(wsId, e.id, action)
      toast.success(action === "stop" ? `Stopped ${e.name}` : action === "pause" ? `Paused ${e.name}` : `Resumed ${e.name}`)
      onChanged()
    } catch (err) {
      toast.error("Couldn't change it", { description: errorText(err) })
    }
  }
  if (error && !rows) return <LoadError message={error} onRetry={onChanged} />
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="hidden grid-cols-[minmax(0,2fr)_130px_minmax(0,1.2fr)_minmax(0,1.2fr)_40px] gap-4 border-b bg-muted/50 px-5 py-2.5 text-[12.5px] font-medium text-muted-foreground md:grid">
        <span>Lead</span>
        <span>Status</span>
        <span>Progress</span>
        <span>Sends from</span>
        <span className="sr-only">Actions</span>
      </div>
      {!rows ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2].map((i) => (
            <Skeleton key={i} className="h-10 w-full" />
          ))}
        </div>
      ) : !rows.length ? (
        <div className="px-5 py-12 text-center">
          <p className="text-[14px] font-medium">No leads in this campaign yet</p>
          <p className="mt-1 text-[13px] text-muted-foreground">
            {social
              ? `Add leads with a ${channel === "linkedin" ? "LinkedIn" : "Instagram"} profile. Each is reached from one account, start to finish.`
              : "Add leads whose Coldbrew email you've approved. Each is sent from one mailbox, start to finish."}
          </p>
          {manager && !archived && (
            <Button className="mt-4" onClick={onAdd}>
              <UserPlus /> Add leads
            </Button>
          )}
        </div>
      ) : (
        <ul className="divide-y divide-rule">
          {rows.map((e) => (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)_40px] items-center gap-x-4 gap-y-1.5 px-5 py-3 md:grid-cols-[minmax(0,2fr)_130px_minmax(0,1.2fr)_minmax(0,1.2fr)_40px]">
              <div className="min-w-0">
                <p className="truncate text-[13.5px] font-medium">{e.name}</p>
                <p className="truncate text-[12.5px] text-muted-foreground">{[social ? e.profileUrl : e.email, e.company].filter(Boolean).join(", ")}</p>
              </div>
              <div className="col-start-1 md:col-start-auto">
                <EnrollmentStatusPill status={e.status} stopReason={e.stopReason} />
              </div>
              <p className="col-start-1 text-[12.5px] text-muted-foreground md:col-start-auto">
                {e.sent} of {steps.length} sent
                {e.status === "active" && e.nextRunAt && <span className="block">{nextLabel(e.nextStepOrder)} around {when(e.nextRunAt)}</span>}
              </p>
              <p className="col-start-1 truncate text-[12.5px] text-muted-foreground md:col-start-auto">{e.sender ?? (social ? "No account" : "No mailbox")}</p>
              <div className="col-start-2 row-span-4 row-start-1 flex justify-end md:col-start-auto md:row-span-1 md:row-start-auto">
                {manager && (
                  <DropdownMenu>
                    <DropdownMenuTrigger asChild>
                      <Button variant="ghost" size="icon" aria-label={`Actions for ${e.name}`}>
                        <MoreHorizontal />
                      </Button>
                    </DropdownMenuTrigger>
                    <DropdownMenuContent align="end" className="min-w-48">
                      <DropdownMenuItem onSelect={() => setPreviewing(e.id)}>
                        <Eye /> {social ? "Preview messages" : "Preview emails"}
                      </DropdownMenuItem>
                      {(e.status === "active" || e.status === "paused") && (
                        <>
                          {e.status === "active" ? (
                            <DropdownMenuItem onSelect={() => void act(e, "pause")}>
                              <Pause /> Pause
                            </DropdownMenuItem>
                          ) : (
                            <DropdownMenuItem onSelect={() => void act(e, "resume")}>
                              <Play /> Resume
                            </DropdownMenuItem>
                          )}
                          <DropdownMenuSeparator />
                          <DropdownMenuItem variant="destructive" onSelect={() => void act(e, "stop")}>
                            <Square /> Stop for good
                          </DropdownMenuItem>
                        </>
                      )}
                    </DropdownMenuContent>
                  </DropdownMenu>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
      {previewing && <PreviewDialog wsId={wsId} enrollmentId={previewing} onClose={() => setPreviewing(null)} />}
    </section>
  )
}
