"use client"

// Under a step's subject or text (specs/004-sequence-variants US1): how many versions its spintax makes and one of
// them, or what's wrong with it. The server does the counting, so the editor and the sending agree.
import { useEffect, useState } from "react"
import { type SpintaxCheck as Result, checkSpintax } from "@/lib/config-api"
import { cn } from "@/lib/utils"

export function SpintaxCheck({ text, className }: { text: string; className?: string }) {
  const [result, setResult] = useState<Result | null>(null)
  const spun = /\{[^{}]*\|/.test(text)

  useEffect(() => {
    if (!spun) return
    let live = true
    const id = setTimeout(() => {
      checkSpintax(text)
        .then((r) => live && setResult(r))
        .catch(() => live && setResult(null))
    }, 300)
    return () => {
      live = false
      clearTimeout(id)
    }
  }, [text, spun])

  if (!spun || !result)
    return null
  if (!result.valid)
    return (
      <p className={cn("text-[12.5px] text-negative", className)} role="status">
        {result.error} Close it with {"}"}, or write \{"{"} for a plain brace.
      </p>
    )
  return (
    <div className={cn("space-y-0.5 text-[12.5px] text-muted-foreground", className)} role="status">
      <p className="tabular-nums">{result.versions >= 10000 ? "10,000+ versions" : `${result.versions.toLocaleString()} versions`}</p>
      <p className="break-words whitespace-pre-wrap">Sample: {result.sample}</p>
    </div>
  )
}

/** The editor's one-line hint about spintax, shown once per step. */
export function SpintaxHint() {
  return <p className="text-[12px] text-muted-foreground">Vary the wording with {"{Hi|Hello}"}: each email gets one option.</p>
}
