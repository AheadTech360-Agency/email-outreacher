"use client"

// A warming mailbox's Warm-up tab and its status badge (specs/006-mailbox-panel US4): today against the ramp, the last
// 7 days as the warmer records them, failures, and warm-up per day. The status is worked out on the server from those
// numbers only (research R4).
import { BarChart } from "@/components/config/analytics/bar-chart"
import { dayLabel } from "@/components/config/analytics/range"
import { StatTile } from "@/components/config/analytics/stat-tile"
import { type MailboxPanel, type WarmupStatus, share } from "@/lib/config-api"
import { cn } from "@/lib/utils"

const LOOK: Record<WarmupStatus, { label: string; why: string; className: string }> = {
  too_early: { label: "Too early", why: "Fewer than 10 warm-up emails received in 7 days: too few to judge where they land.", className: "bg-pill-neutral text-pill-neutral-ink" },
  needs_review: { label: "Needs review", why: "Under 80% of its warm-up mail landed in the inbox over 7 days.", className: "bg-pill-negative text-pill-negative-ink" },
  ramping: { label: "Ramping", why: "Landing well, still working up to its full daily target.", className: "bg-pill-warning text-pill-warning-ink" },
  ready: { label: "Ready", why: "At its full daily target, with at least 80% landing in the inbox.", className: "bg-pill-positive text-pill-positive-ink" },
}

export function WarmupBadge({ status, className }: { status: WarmupStatus; className?: string }) {
  const look = LOOK[status]
  return (
    <span className={cn("inline-flex rounded-full px-2 py-0.5 text-[12px] font-medium whitespace-nowrap", look.className, className)} title={look.why}>
      {look.label}
    </span>
  )
}

const at = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

export function WarmupTab({ warmup: w }: { warmup: NonNullable<MailboxPanel["warmup"]> }) {
  const landed = w.inbox7d + w.spam7d
  return (
    <div className="space-y-7">
      <section className="space-y-3">
        <h3 className="text-[14px] font-semibold">Warm-up status</h3>
        <div role="status" aria-label="Warm-up status" className="flex flex-wrap items-center gap-3 rounded-xl border px-4 py-3">
          <WarmupBadge status={w.status} />
          <span className="text-[13px] text-muted-foreground">{LOOK[w.status].why}</span>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-[14px] font-semibold">Today</h3>
        <div className="rounded-xl border px-4 py-3.5">
          <p className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <span className="text-[18px] font-semibold tabular-nums">{`${w.sentToday} of ${w.targetToday} today`}</span>
            {w.targetToday < w.dailyTarget && <span className="text-[13px] text-muted-foreground">{`working up to ${w.dailyTarget} a day`}</span>}
          </p>
          {w.daysLeft > 0 && (
            <p className="mt-1.5 text-[12.5px] text-muted-foreground">{`${w.daysLeft} ${w.daysLeft === 1 ? "day" : "days"} left at the current ramp`}</p>
          )}
          <p className="text-[12.5px] text-muted-foreground">Resets at 00:00 UTC</p>
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-[14px] font-semibold">Last 7 days</h3>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <StatTile label="Received" value={w.received7d} />
          <StatTile label="In the inbox" value={w.inbox7d} share={share(w.inbox7d, landed)} hint="of those whose landing is known" />
          <StatTile label="In spam" value={w.spam7d} share={share(w.spam7d, landed)} />
          <StatTile label="Rescued from spam" value={w.rescued7d} />
          <StatTile label="Replied to" value={w.replied7d} />
        </div>
      </section>

      <section className="space-y-3">
        <h3 className="text-[14px] font-semibold">Warm-up per day, 30 days</h3>
        {w.daily.every((d) => d.sent === 0 && d.received === 0) ? (
          <p className="rounded-xl border border-dashed px-4 py-6 text-center text-[13px] text-muted-foreground">No warm-up mail in the last 30 days.</p>
        ) : (
          <BarChart
            title="Warm-up per day, 30 days"
            categoryLabel="Day"
            categories={w.daily.map((d) => d.day)}
            series={[
              { key: "sent", label: "Sent", values: w.daily.map((d) => d.sent) },
              { key: "received", label: "Received", values: w.daily.map((d) => d.received) },
            ]}
            labelFor={(d) => dayLabel(d)}
            shortLabelFor={(d) => dayLabel(d, true)}
          />
        )}
      </section>

      <section className="space-y-3">
        <h3 className="text-[14px] font-semibold">Warm-up failures</h3>
        {w.failures30d === 0 || !w.lastFailure ? (
          <p className="text-[13px] text-muted-foreground">No failed warm-up sends in the last 30 days.</p>
        ) : (
          <>
            <p className="text-[13.5px]">
              <span className="font-medium">{w.failures30d === 1 ? "1 failed warm-up send" : `${w.failures30d} failed warm-up sends`}</span> in the last 30
              days. Latest {at(w.lastFailure.at)}:
            </p>
            <p className="rounded-lg border bg-muted/40 px-3 py-2 text-[13px] leading-5 break-words">{w.lastFailure.error}</p>
          </>
        )}
      </section>
    </div>
  )
}
