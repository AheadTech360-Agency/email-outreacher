// One analytics number (specs/005-sending-analytics): its label, the count, and the share it's of (or "–" when there's
// nothing to divide by, FR-005).
import { cn } from "@/lib/utils"

export function StatTile({ label, value, share, hint, className }: { label: string; value: number; share?: string; hint?: string; className?: string }) {
  return (
    <div className={cn("min-w-0 rounded-xl border bg-card px-4 py-3.5", className)} role="group" aria-label={label}>
      <p className="truncate text-[12.5px] text-muted-foreground">{label}</p>
      <p className="mt-1 flex items-baseline gap-2">
        <span className="text-[22px] font-semibold leading-none tabular-nums">{value.toLocaleString()}</span>
        {share !== undefined && <span className="text-[13px] font-medium tabular-nums text-muted-foreground">{share}</span>}
      </p>
      {hint && <p className="mt-1.5 truncate text-[12px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
