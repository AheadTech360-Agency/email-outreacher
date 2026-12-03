"use client"

// A campaign's "Needs attention" (specs/002-sending-rules US7): what's stopping it from sending, worked out by the API
// each time it's read, so fixed problems are simply gone.
import { CircleAlert } from "lucide-react"
import { LoadError } from "@/components/config/load-error"
import { Skeleton } from "@/components/ui/skeleton"
import { type AttentionItem, fetchAttention, useApi } from "@/lib/config-api"

const OVERDUE: Record<string, string> = {
  daily_limit: "the campaign reached its daily limit",
  window_closed: "its sending hours are closed",
  mailbox_disconnected: "its mailbox is disconnected",
  no_capacity: "its mailbox had no room left",
}

function describe(i: AttentionItem): { title: string; detail: string } {
  const who = i.lead ? i.lead.email || i.lead.name : ""
  switch (i.kind) {
    case "mailbox_disconnected":
      return { title: `${i.mailbox} is disconnected`, detail: `${i.reason ?? ""} ${i.leads ? `${i.leads} leads are waiting on it.` : ""}`.trim() }
    case "failed_send":
      return { title: `Email ${i.step} to ${who} didn't send`, detail: i.reason ?? "" }
    case "missing_variable":
      return { title: `${who} is paused at email ${i.step}`, detail: `It uses {{${i.variable}}}, which is empty for them. Add a fallback, or fill it in and resume.` }
    case "overdue":
      return { title: `${who} is more than a day late`, detail: `Email ${i.step} is waiting: likely ${OVERDUE[i.reason ?? ""] ?? "no capacity"}.` }
    case "auto_paused":
      return {
        title: `Paused: ${i.reason ?? "stopped by itself"}`,
        detail: (i.reason ?? "").includes("bounce")
          ? "Check the bounced addresses and the list they came from, then start the campaign again."
          : "Restore the ICP, then start the campaign again.",
      }
  }
}

export function AttentionList({ wsId, campaignId }: { wsId: string; campaignId: string }) {
  const list = useApi(() => fetchAttention(wsId, campaignId), [wsId, campaignId])
  if (list.error && !list.data) return <LoadError message={list.error} onRetry={list.reload} />
  if (!list.data) return <Skeleton className="h-32 w-full rounded-xl" />
  return (
    <section aria-labelledby="attention-heading" className="rounded-xl border bg-card">
      <h2 id="attention-heading" className="border-b px-5 py-3.5 text-[14px] font-semibold">
        Needs attention
      </h2>
      {list.data.items.length === 0 ? (
        <p className="px-5 py-6 text-[13.5px] text-muted-foreground">Nothing is stopping this campaign.</p>
      ) : (
        <ul className="divide-y divide-rule">
          {list.data.items.map((item, n) => {
            const { title, detail } = describe(item)
            return (
              <li key={`${item.kind}-${n}`} className="flex items-start gap-3 px-5 py-3.5">
                <CircleAlert className="mt-0.5 size-4 flex-none text-warning" aria-hidden />
                <div className="min-w-0">
                  <p className="text-[13.5px] font-medium">{title}</p>
                  {detail && <p className="text-[12.5px] leading-[18px] text-muted-foreground">{detail}</p>}
                </div>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
