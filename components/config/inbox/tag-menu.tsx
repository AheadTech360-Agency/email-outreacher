"use client"

// A conversation's tag in the Master Inbox (specs/003-master-inbox US4): the badge on a row and in the thread, and the
// menu a person changes it with (a tag a person sets is never replaced automatically).
import { ChevronDown } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { type Tag, TAG_LABEL } from "@/lib/config-api"
import { cn } from "@/lib/utils"

const TAG_STYLE: Record<Tag, string> = {
  interested: "border-transparent bg-emerald-500/12 text-emerald-700 dark:text-emerald-300",
  not_interested: "border-transparent bg-muted text-muted-foreground",
  neutral: "border-border bg-transparent text-foreground",
  unsubscribe: "border-transparent bg-destructive/10 text-destructive dark:bg-destructive/20",
  out_of_office: "border-transparent bg-amber-500/12 text-amber-800 dark:text-amber-300",
}
const TAGS = Object.keys(TAG_LABEL) as Tag[]

export function TagBadge({ tag, className }: { tag: Tag | null; className?: string }) {
  if (!tag) return null
  return (
    <Badge variant="outline" className={cn("font-medium", TAG_STYLE[tag], className)}>
      {TAG_LABEL[tag]}
    </Badge>
  )
}

export function TagMenu({
  tag,
  setBy,
  disabled,
  onChange,
}: {
  tag: Tag | null
  /** Who set it, when a person did. */
  setBy: string | null
  disabled?: boolean
  onChange: (tag: Tag) => void
}) {
  return (
    <div className="flex items-center gap-2">
      <DropdownMenu>
        <DropdownMenuTrigger asChild disabled={disabled}>
          <Button variant="outline" size="sm" className="h-7 gap-1.5 px-2" aria-label={`Change tag (now ${tag ? TAG_LABEL[tag] : "none"})`}>
            {tag ? <TagBadge tag={tag} className="h-4 px-1.5" /> : <span className="text-muted-foreground">No tag</span>}
            <ChevronDown className="size-3.5 text-muted-foreground" aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="min-w-44">
          <DropdownMenuLabel className="text-xs font-normal text-muted-foreground">Tag this conversation</DropdownMenuLabel>
          <DropdownMenuRadioGroup value={tag ?? ""} onValueChange={(v) => onChange(v as Tag)}>
            {TAGS.map((t) => (
              <DropdownMenuRadioItem key={t} value={t}>
                {TAG_LABEL[t]}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
      <span className="text-[12px] text-muted-foreground">{setBy ? `Set by ${setBy}` : tag ? "Set automatically" : ""}</span>
    </div>
  )
}
