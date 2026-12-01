"use client"

// The range picker and day labels the analytics views share (specs/005-sending-analytics). Days are UTC days.
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"

export function dayLabel(day: string, short = false): string {
  const d = new Date(`${day}T00:00:00Z`)
  return d.toLocaleDateString(
    "en-US",
    short ? { month: "short", day: "numeric", timeZone: "UTC" } : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" },
  )
}

export function RangePicker<T extends string | number>({ value, options, onChange }: { value: T; options: { value: T; label: string }[]; onChange: (v: T) => void }) {
  return (
    <Tabs value={String(value)} onValueChange={(v) => onChange(options.find((o) => String(o.value) === v)!.value)}>
      <TabsList aria-label="Range">
        {options.map((o) => (
          <TabsTrigger key={String(o.value)} value={String(o.value)}>
            {o.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}
