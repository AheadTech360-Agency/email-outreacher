"use client"

// Sends by hour of day in the campaign's own time zone (specs/005-sending-analytics FR-006).
import { BarChart } from "@/components/config/analytics/bar-chart"

function hourLabel(h: string, short = false): string {
  const n = Number(h)
  const twelve = n % 12 === 0 ? 12 : n % 12
  const half = n < 12 ? "AM" : "PM"
  return short ? `${twelve}${half === "AM" ? "a" : "p"}` : `${twelve}:00 ${half}`
}

export function HourChart({ hours, timezone }: { hours: { hour: number; sent: number }[]; timezone: string }) {
  return (
    <BarChart
      title={`Sends by hour (${timezone})`}
      categoryLabel="Hour"
      categories={hours.map((h) => String(h.hour))}
      series={[{ key: "sent", label: "Sent", values: hours.map((h) => h.sent) }]}
      labelFor={(h) => hourLabel(h)}
      shortLabelFor={(h) => hourLabel(h, true)}
    />
  )
}
