"use client"

// The range picker and day labels the analytics views share (specs/005-sending-analytics). Days are UTC days.
// "Custom" picks any start and end date (both included, at most a year).
import { useState } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import type { DayRange } from "@/lib/config-api"

export function dayLabel(day: string, short = false): string {
  const d = new Date(`${day}T00:00:00Z`)
  return d.toLocaleDateString(
    "en-US",
    short ? { month: "short", day: "numeric", timeZone: "UTC" } : { weekday: "short", month: "short", day: "numeric", timeZone: "UTC" },
  )
}

const today = () => new Date().toISOString().slice(0, 10)
const daysAgo = (n: number) => new Date(Date.now() - n * 86_400_000).toISOString().slice(0, 10)

/** The UTC days a preset covers ("7d": the last 7 days, today included); null for all time. */
export function presetRange(key: string): DayRange | null {
  const n = key === "7d" ? 7 : key === "30d" ? 30 : 0
  return n ? { from: daysAgo(n - 1), to: today() } : null
}

export function RangePicker<T extends string | number>({
  value,
  options,
  onChange,
  custom,
  onCustom,
}: {
  value: T
  options: { value: T; label: string }[]
  onChange: (v: T) => void
  custom?: DayRange | null
  onCustom?: (r: DayRange | null) => void
}) {
  const [editing, setEditing] = useState(false)
  const [from, setFrom] = useState(custom?.from ?? daysAgo(13))
  const [to, setTo] = useState(custom?.to ?? today())
  const shown = editing || custom ? "custom" : String(value)
  const valid = !!from && !!to && from <= to
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      {onCustom && shown === "custom" && (
        <form
          className="flex flex-wrap items-center gap-1.5"
          onSubmit={(e) => {
            e.preventDefault()
            if (valid) onCustom({ from, to })
          }}
        >
          <Input type="date" aria-label="From" className="h-8 w-[150px]" value={from} max={to || today()} onChange={(e) => setFrom(e.target.value)} />
          <span className="text-[12.5px] text-muted-foreground">to</span>
          <Input type="date" aria-label="To" className="h-8 w-[150px]" value={to} min={from} max={today()} onChange={(e) => setTo(e.target.value)} />
          <Button type="submit" size="sm" disabled={!valid || (custom?.from === from && custom?.to === to)}>
            Show
          </Button>
        </form>
      )}
      <Tabs
        value={shown}
        onValueChange={(v) => {
          if (v === "custom") return setEditing(true)
          setEditing(false)
          onCustom?.(null)
          onChange(options.find((o) => String(o.value) === v)!.value)
        }}
      >
        <TabsList aria-label="Range">
          {options.map((o) => (
            <TabsTrigger key={String(o.value)} value={String(o.value)}>
              {o.label}
            </TabsTrigger>
          ))}
          {onCustom && <TabsTrigger value="custom">Custom</TabsTrigger>}
        </TabsList>
      </Tabs>
    </div>
  )
}
