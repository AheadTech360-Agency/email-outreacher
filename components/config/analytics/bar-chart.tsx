"use client"

// Bars per category (a day, an hour) for one or more series, in SVG, no chart package (specs/005-sending-analytics R8).
// Grouped or stacked. Each chart carries a table of the same numbers: always there for screen readers, shown on request
// (the lighter series colours sit under 3:1 against the sheet, so the numbers stay readable). Series colours come in a
// fixed order and were checked for colour-blind separation in both themes.
import { useEffect, useRef, useState } from "react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"

export interface Series {
  key: string
  label: string
  values: number[]
}

const COLOURS = ["var(--s1)", "var(--s2)", "var(--s3)", "var(--s4)"]
const PALETTE =
  "[--s1:#4f46e5] [--s2:#0ea5e9] [--s3:#f59e0b] [--s4:#f43f5e] dark:[--s1:#8b5cf6] dark:[--s2:#0891b2] dark:[--s3:#d97706] dark:[--s4:#e11d48]"
const H = 200
const PAD = { top: 8, right: 8, bottom: 24, left: 36 }
const GAP = 2

function niceMax(n: number): number {
  if (n <= 4) return 4
  const step = 10 ** Math.floor(Math.log10(n))
  for (const m of [1, 2, 2.5, 5, 10]) if (m * step >= n) return m * step
  return 10 * step
}

/** A bar whose data end (the top) is rounded and whose base sits square on the baseline. */
function bar(x: number, y: number, w: number, h: number, round: boolean): string {
  if (h <= 0 || w <= 0) return ""
  const r = round ? Math.min(4, w / 2, h) : 0
  return `M${x},${y + h}V${y + r}Q${x},${y} ${x + r},${y}H${x + w - r}Q${x + w},${y} ${x + w},${y + r}V${y + h}Z`
}

export function BarChart({
  title,
  categories,
  categoryLabel,
  series,
  stacked = false,
  labelFor = (c) => c,
  shortLabelFor = labelFor,
}: {
  title: string
  categories: string[]
  /** The table's first column heading, e.g. "Day" or "Hour". */
  categoryLabel: string
  series: Series[]
  stacked?: boolean
  labelFor?: (category: string) => string
  shortLabelFor?: (category: string) => string
}) {
  const box = useRef<HTMLDivElement>(null)
  const [width, setWidth] = useState(640)
  const [hover, setHover] = useState<number | null>(null)
  const [showTable, setShowTable] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(([entry]) => setWidth(Math.max(280, Math.floor(entry.contentRect.width))))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])

  const n = categories.length
  const plotW = width - PAD.left - PAD.right
  const plotH = H - PAD.top - PAD.bottom
  const tallest = Math.max(0, ...categories.map((_, i) => (stacked ? series.reduce((t, s) => t + s.values[i], 0) : Math.max(0, ...series.map((s) => s.values[i])))))
  const max = niceMax(tallest)
  const y = (v: number) => PAD.top + plotH - (v / max) * plotH
  const slot = plotW / Math.max(1, n)
  const groupW = Math.max(2, Math.min(slot * 0.7, stacked ? 28 : 12 * series.length + GAP * (series.length - 1)))
  const barW = stacked ? groupW : Math.max(1, (groupW - GAP * (series.length - 1)) / series.length)
  const every = Math.max(1, Math.ceil(n / Math.max(1, Math.floor(plotW / 56))))
  const ticks = [0, max / 2, max]

  return (
    <figure className={cn("min-w-0", PALETTE)} aria-label={title}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <figcaption className="text-[14px] font-semibold">{title}</figcaption>
        <div className="flex items-center gap-3">
          {series.length > 1 && (
            <ul className="flex flex-wrap items-center gap-3 text-[12.5px] text-muted-foreground" aria-label="Legend">
              {series.map((s, i) => (
                <li key={s.key} className="flex items-center gap-1.5">
                  <span className="size-2.5 rounded-[3px]" style={{ background: COLOURS[i] }} aria-hidden />
                  {s.label}
                </li>
              ))}
            </ul>
          )}
          <Button variant="ghost" size="sm" className="h-7 px-2 text-[12.5px]" onClick={() => setShowTable((v) => !v)} aria-pressed={showTable}>
            {showTable ? "Hide table" : "Show table"}
          </Button>
        </div>
      </div>
      <div ref={box} className="relative mt-3" onMouseLeave={() => setHover(null)}>
        <svg width={width} height={H} className="block max-w-full" role="img" aria-hidden>
          {ticks.map((t) => (
            <g key={t}>
              <line x1={PAD.left} x2={width - PAD.right} y1={y(t)} y2={y(t)} className="stroke-rule" strokeWidth={1} />
              <text x={PAD.left - 6} y={y(t)} dy="0.32em" textAnchor="end" className="fill-muted-foreground text-[11px] tabular-nums">
                {Number.isInteger(t) ? t : t.toFixed(1)}
              </text>
            </g>
          ))}
          {categories.map((c, i) => {
            const left = PAD.left + slot * i + (slot - groupW) / 2
            let base = 0
            return (
              <g key={c} opacity={hover === null || hover === i ? 1 : 0.45}>
                {series.map((s, si) => {
                  const v = s.values[i]
                  if (stacked) {
                    const top = y(base + v)
                    const h = y(base) - top - (base > 0 ? GAP : 0)
                    const isTop = series.slice(si + 1).every((later) => later.values[i] === 0)
                    base += v
                    return <path key={s.key} d={bar(left, top, barW, h, isTop)} fill={COLOURS[si]} />
                  }
                  const top = y(v)
                  return <path key={s.key} d={bar(left + si * (barW + GAP), top, barW, y(0) - top, true)} fill={COLOURS[si]} />
                })}
                {i % every === 0 && (
                  <text x={PAD.left + slot * i + slot / 2} y={H - 6} textAnchor="middle" className="fill-muted-foreground text-[11px]">
                    {shortLabelFor(c)}
                  </text>
                )}
                <rect x={PAD.left + slot * i} y={PAD.top} width={slot} height={plotH} fill="transparent" onMouseEnter={() => setHover(i)} />
              </g>
            )
          })}
        </svg>
        {hover !== null && (
          <div
            className="pointer-events-none absolute top-0 z-10 min-w-36 rounded-lg border bg-popover px-3 py-2 text-[12.5px] shadow-sm"
            style={{ left: Math.min(Math.max(0, PAD.left + slot * hover + slot / 2 - 72), Math.max(0, width - 160)) }}
          >
            <p className="font-medium">{labelFor(categories[hover])}</p>
            {series.map((s, i) => (
              <p key={s.key} className="mt-1 flex items-center justify-between gap-4 text-muted-foreground">
                <span className="flex items-center gap-1.5">
                  <span className="size-2 rounded-[2px]" style={{ background: COLOURS[i] }} aria-hidden />
                  {s.label}
                </span>
                <span className="font-medium tabular-nums text-foreground">{s.values[hover].toLocaleString()}</span>
              </p>
            ))}
          </div>
        )}
      </div>
      <div className={showTable ? "mt-3 max-h-72 overflow-auto rounded-lg border" : "sr-only"}>
        <table className="w-full text-[13px]" aria-label={`${title} (table)`}>
          <thead className="bg-muted/60 text-left text-muted-foreground">
            <tr>
              <th scope="col" className="px-3 py-2 font-medium">{categoryLabel}</th>
              {series.map((s) => (
                <th key={s.key} scope="col" className="px-3 py-2 text-right font-medium">{s.label}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-rule">
            {categories.map((c, i) => (
              <tr key={c}>
                <th scope="row" className="px-3 py-1.5 text-left font-normal">{labelFor(c)}</th>
                {series.map((s) => (
                  <td key={s.key} className="px-3 py-1.5 text-right tabular-nums">{s.values[i]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </figure>
  )
}
