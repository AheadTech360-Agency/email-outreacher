"use client"

// A campaign email step's A/B variants (specs/004-sequence-variants US2, US4): each version's subject and text, how leads
// split across them, and pausing one. While the campaign runs only pausing works (the rest is locked, Phase 1).
import { useState } from "react"
import { Pause, Play, Plus, Trash2 } from "lucide-react"
import { SpintaxCheck } from "@/components/config/spintax-check"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import type { Step, Variant, VariantLetter } from "@/lib/config-api"
import { cn } from "@/lib/utils"

const LETTERS: VariantLetter[] = ["A", "B", "C", "D", "E"]

/** Each active variant's share of new leads, in percent (paused ones get none). */
export function shares(step: Pick<Step, "split" | "variants">): Record<string, number> {
  const variants = step.variants ?? []
  const active = variants.filter((v) => !v.paused)
  const weight = (v: Variant) => (step.split === "percent" ? v.weight : 1)
  const total = active.reduce((sum, v) => sum + weight(v), 0)
  return Object.fromEntries(variants.map((v) => [v.letter, v.paused || !total ? 0 : Math.round((weight(v) / total) * 100)]))
}

/** "2 variants · A 70% · B 30% (paused)": the split as set, paused ones marked. */
export function variantSummary(step: Pick<Step, "split" | "variants">): string {
  const variants = step.variants ?? []
  const equal = Math.round(100 / Math.max(1, variants.length))
  const parts = variants.map((v) => `${v.letter} ${step.split === "percent" ? v.weight : equal}%${v.paused ? " (paused)" : ""}`)
  return `${variants.length} variants · ${parts.join(" · ")}`
}

/** A plain step becomes variant A, and a new empty B is added. */
export function withVariant(step: Step): Step {
  const variants = step.variants?.length ? step.variants : [{ letter: "A" as const, subject: step.subject, body: step.body, weight: 50, paused: false }]
  if (variants.length >= LETTERS.length) return step
  const letter = LETTERS[variants.length]
  return { ...step, split: step.split ?? "equal", variants: [...variants, { letter, subject: step.subject, body: "", weight: 50, paused: false }] }
}

/** The step as it's saved: variant A's text mirrored in; one variant left is a plain step again. */
export function savedStep(step: Step): Step {
  const variants = step.variants ?? []
  if (variants.length < 2) {
    const only = variants[0]
    return { ...step, subject: only?.subject ?? step.subject, body: only?.body ?? step.body, variants: undefined, split: undefined }
  }
  const relettered = variants.map((v, i) => ({ ...v, letter: LETTERS[i] }))
  return { ...step, subject: relettered[0].subject, body: relettered[0].body, split: step.split ?? "equal", variants: relettered }
}

export function StepVariants({
  step,
  index,
  showSubject,
  fieldsOff,
  running,
  manager,
  onChange,
  onPause,
}: {
  step: Step
  index: number
  /** A new-thread step (or email 1) has its own subject. */
  showSubject: boolean
  /** Everything read-only (a running campaign, or saving). */
  fieldsOff: boolean
  /** The campaign runs: pausing a variant is still allowed, straight away. */
  running: boolean
  manager: boolean
  onChange: (patch: Partial<Step>) => void
  onPause?: (letter: VariantLetter, paused: boolean) => Promise<void>
}) {
  const variants = step.variants ?? []
  // A variant just added (no text yet) opens first, so it can be written straight away.
  const [current, setCurrent] = useState<VariantLetter>(() => {
    const last = variants[variants.length - 1]
    return last && !last.body ? last.letter : (variants[0]?.letter ?? "A")
  })
  const [busy, setBusy] = useState(false)
  const n = index + 1
  const percent = step.split === "percent"
  const total = variants.reduce((sum, v) => sum + v.weight, 0)
  const selected = variants.find((v) => v.letter === current) ?? variants[0]
  const set = (letter: VariantLetter, patch: Partial<Variant>) => onChange({ variants: variants.map((v) => (v.letter === letter ? { ...v, ...patch } : v)) })

  const togglePause = async (v: Variant) => {
    if (running && onPause) {
      setBusy(true)
      try {
        await onPause(v.letter, !v.paused)
      } finally {
        setBusy(false)
      }
    } else set(v.letter, { paused: !v.paused })
  }

  if (!selected) return null
  return (
    <section aria-label={`Variants of email ${n}`} className="space-y-3 rounded-lg border bg-muted/30 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-[12.5px] font-medium tabular-nums">{variantSummary(step)}</p>
        <div role="radiogroup" aria-label={`Split of email ${n}`} className="flex items-center gap-1 text-[12.5px]">
          {(["equal", "percent"] as const).map((mode) => (
            <label key={mode} className={cn("flex items-center gap-1.5 rounded-md px-2 py-1", (step.split ?? "equal") === mode && "bg-background shadow-xs")}>
              <input type="radio" name={`split-${n}`} value={mode} checked={(step.split ?? "equal") === mode} disabled={fieldsOff}
                onChange={() => onChange({ split: mode, variants: variants.map((v) => ({ ...v, weight: mode === "percent" ? Math.round(100 / variants.length) : 1 })) })} />
              {mode === "equal" ? "Equal" : "Percent"}
            </label>
          ))}
        </div>
      </div>

      <div role="tablist" aria-label={`Variant of email ${n}`} className="flex flex-wrap gap-1">
        {variants.map((v) => (
          <button key={v.letter} type="button" role="tab" aria-selected={v.letter === selected.letter} onClick={() => setCurrent(v.letter)}
            className={cn("rounded-md border px-2.5 py-1 text-[12.5px]", v.letter === selected.letter ? "border-foreground/30 bg-background font-medium" : "text-muted-foreground")}>
            Variant {v.letter}
            {v.paused && <span className="ml-1 text-muted-foreground">(paused)</span>}
            {typeof v.sent === "number" && v.sent > 0 && <span className="ml-1 text-muted-foreground tabular-nums">· {v.sent} sent</span>}
          </button>
        ))}
      </div>

      {percent && (
        <div className="flex flex-wrap items-end gap-3">
          {variants.map((v) => (
            <div key={v.letter} className="space-y-1">
              <Label htmlFor={`share-${n}-${v.letter}`} className="text-[12px]">
                Share of variant {v.letter} (%)
              </Label>
              <Input id={`share-${n}-${v.letter}`} type="number" min={1} max={100} className="h-8 w-24 tabular-nums" value={v.weight} disabled={fieldsOff}
                onChange={(e) => set(v.letter, { weight: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} />
            </div>
          ))}
          <p className={cn("pb-1.5 text-[12px] tabular-nums", total === 100 ? "text-muted-foreground" : "text-negative")}>
            {total === 100 ? "Adds up to 100%" : `Adds up to ${total}%; make it 100%`}
          </p>
        </div>
      )}

      <div className="space-y-2">
        {showSubject && (
          <>
            <Input aria-label={`Subject of email ${n}, variant ${selected.letter}`} placeholder="Subject" value={selected.subject} disabled={fieldsOff}
              onChange={(e) => set(selected.letter, { subject: e.target.value })} />
            <SpintaxCheck text={selected.subject} />
          </>
        )}
        <Textarea aria-label={`Text of email ${n}, variant ${selected.letter}`} rows={4} value={selected.body} disabled={fieldsOff}
          onChange={(e) => set(selected.letter, { body: e.target.value })} className="font-[inherit] leading-6" />
        <SpintaxCheck text={selected.body} />
      </div>

      {manager && (
        <div className="flex flex-wrap gap-1.5">
          {variants.map((v) => (
            <Button key={v.letter} type="button" variant="outline" size="sm" disabled={busy || (fieldsOff && !running)}
              onClick={() => {
                setCurrent(v.letter)
                void togglePause(v)
              }}>
              {v.paused ? <Play aria-hidden /> : <Pause aria-hidden />}
              {v.paused ? `Resume variant ${v.letter}` : `Pause variant ${v.letter}`}
            </Button>
          ))}
          <Button type="button" variant="ghost" size="sm" disabled={fieldsOff || (selected.sent ?? 0) > 0}
            title={(selected.sent ?? 0) > 0 ? "It was sent to some leads: pause it instead." : undefined}
            onClick={() => {
              const rest = variants.filter((v) => v.letter !== selected.letter)
              setCurrent(rest[0].letter)
              // One left: a plain step again, with that variant's text.
              onChange(rest.length > 1 ? { variants: rest } : { variants: undefined, split: undefined, subject: rest[0].subject, body: rest[0].body })
            }}>
            <Trash2 aria-hidden /> Remove variant {selected.letter}
          </Button>
          {variants.length < LETTERS.length && (
            <AddVariantButton index={index} disabled={fieldsOff} onAdd={() => {
              const next = withVariant(step)
              onChange(next)
              setCurrent(LETTERS[variants.length])
            }} />
          )}
        </div>
      )}
    </section>
  )
}

export function AddVariantButton({ index, disabled, onAdd }: { index: number; disabled: boolean; onAdd: () => void }) {
  return (
    <Button type="button" variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-[12.5px]" disabled={disabled} onClick={onAdd}>
      <Plus aria-hidden /> Add variant to email {index + 1}
    </Button>
  )
}
