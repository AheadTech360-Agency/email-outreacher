"use client"

// The sending pool's room today (specs/006-mailbox-panel US3): connected mailboxes, today's sends against their limits,
// what's left, and the workspace cap when it's what stops sending first. Days are UTC, like the daily limit.
import { type SendingCapacity } from "@/lib/config-api"

export function CapacitySummary({ data }: { data: SendingCapacity }) {
  const capped = data.cap !== null && data.cap < data.limit
  const tiles: [string, string, string][] = [
    ["Connected mailboxes", `${data.connected} of ${data.total}`, "can send today"],
    ["Sent today", data.sentToday.toLocaleString(), `of ${data.limit.toLocaleString()}`],
    ["Left today", data.left.toLocaleString(), "Resets at 00:00 UTC"],
    ...(capped ? [["Workspace cap", data.cap!.toLocaleString(), "a day, all mailboxes"] as [string, string, string]] : []),
    ...(data.warmupTarget > 0 ? [["Warm-up today", data.warmupSentToday.toLocaleString(), `of ${data.warmupTarget.toLocaleString()}, mailboxes warming too`] as [string, string, string]] : []),
  ]
  return (
    <section aria-label="Sending capacity today" className="mb-6">
      <div className={`grid grid-cols-2 gap-px overflow-hidden rounded-xl border bg-rule ${tiles.length >= 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
        {tiles.map(([label, value, sub]) => (
          <div key={label} role="group" aria-label={label} className="bg-card px-4 py-3.5">
            <p className="text-[12.5px] text-muted-foreground">{label}</p>
            <p className="mt-0.5">
              <span className="text-[22px] leading-7 font-semibold tabular-nums">{value}</span>
              <span className="ml-2 text-[12px] text-muted-foreground">{sub}</span>
            </p>
          </div>
        ))}
      </div>
    </section>
  )
}
