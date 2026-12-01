"use client"

// A campaign's subsequences (specs/004-sequence-variants US3, US4): follow-up branches started by a tag, finishing
// without a reply, or a phrase in a reply, sent in the lead's thread from the lead's mailbox. Management and admins add
// and edit them while the campaign is paused, and pause or resume them any time; everyone sees them.
import { useState } from "react"
import { GitBranch, Pause, Pencil, Play, Plus, Trash2 } from "lucide-react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import { SpintaxCheck } from "@/components/config/spintax-check"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import {
  type Subsequence,
  type SubsequenceInput,
  type SubsequenceTrigger,
  type TriggerTag,
  TAG_LABEL,
  addSubsequence,
  deleteSubsequence,
  editSubsequence,
  errorText,
  fetchSubsequences,
  setSubsequenceStatus,
  useApi,
} from "@/lib/config-api"

const TRIGGERS: { value: SubsequenceTrigger; label: string }[] = [
  { value: "tag", label: "The tag becomes…" },
  { value: "no_reply", label: "They finish without replying" },
  { value: "phrase", label: "A reply contains…" },
]
const TAGS: TriggerTag[] = ["interested", "not_interested", "neutral", "out_of_office"]

export function triggerText(s: SubsequenceInput): string {
  if (s.trigger === "tag" && s.tag) return `When the tag becomes ${TAG_LABEL[s.tag]} (${s.aiTags ? "a person's or the AI's" : "set by a person"})`
  if (s.trigger === "phrase") return `When a reply contains "${s.phrase ?? ""}"`
  return "When they finish the campaign without replying"
}

const delayText = (steps: SubsequenceInput["steps"]) =>
  steps.map((st, i) => `${i === 0 ? "" : "then "}${st.delayDays ? `${st.delayDays} day${st.delayDays === 1 ? "" : "s"} later` : "right away"}`).join(", ")

export function Subsequences({ wsId, campaignId, manager, locked }: { wsId: string; campaignId: string; manager: boolean; locked: boolean }) {
  const list = useApi(() => fetchSubsequences(wsId, campaignId), [wsId, campaignId])
  const [editing, setEditing] = useState<Subsequence | "new" | null>(null)
  const [busy, setBusy] = useState(false)

  const act = async (what: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await what()
      toast.success(done)
      list.reload()
    } catch (e) {
      toast.error("That didn't work", { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  if (list.error && !list.data) return <LoadError message={list.error} onRetry={list.reload} />
  if (!list.data) return <Skeleton className="h-32 w-full rounded-xl" />

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="space-y-1">
          <h2 className="text-[15px] font-semibold">Subsequences</h2>
          <p className="max-w-[68ch] text-[13px] text-muted-foreground">
            Follow up the moment something happens: a tag, finishing without a reply, or a phrase in a reply. They answer in the
            lead&apos;s thread, from the mailbox the lead was emailed from, once per lead.
          </p>
        </div>
        {manager && (
          <Button onClick={() => setEditing("new")} disabled={locked || list.data.length >= 10} title={locked ? "Pause the campaign to add one." : undefined}>
            <Plus aria-hidden /> Add subsequence
          </Button>
        )}
      </div>
      {locked && manager && <p className="text-[12.5px] text-muted-foreground">Pause the campaign to add or edit subsequences. Pausing one works while it runs.</p>}

      {list.data.length === 0 ? (
        <section className="rounded-xl border border-dashed px-6 py-10 text-center">
          <GitBranch className="mx-auto size-5 text-muted-foreground" aria-hidden />
          <h3 className="mt-2 text-[14px] font-semibold">No subsequences yet</h3>
          <p className="mx-auto mt-1 max-w-[46ch] text-[13px] text-muted-foreground">
            For example: send your booking link when someone is tagged Interested, or one last try a week after the campaign ends.
          </p>
        </section>
      ) : (
        <ul className="divide-y rounded-xl border bg-card">
          {list.data.map((s) => (
            <li key={s.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
              <div className="min-w-0 space-y-0.5">
                <p className="text-[14px] font-medium">
                  {s.name}
                  {s.status === "paused" && <span className="ml-2 rounded bg-muted px-1.5 py-0.5 text-[11px] text-muted-foreground">Paused</span>}
                </p>
                <p className="text-[12.5px] text-muted-foreground">{triggerText(s)}</p>
                <p className="text-[12.5px] text-muted-foreground">
                  {s.steps.length} email{s.steps.length === 1 ? "" : "s"}: {delayText(s.steps)}
                </p>
                <p className="text-[12.5px] tabular-nums text-muted-foreground">
                  {s.stats.started} started · {s.stats.active} in progress · {s.stats.completed} finished · {s.stats.stopped} stopped
                </p>
              </div>
              {manager && (
                <div className="flex flex-wrap gap-1.5">
                  <Button variant="outline" size="sm" disabled={busy}
                    onClick={() => void act(() => setSubsequenceStatus(wsId, campaignId, s.id, s.status === "active" ? "paused" : "active"),
                                            s.status === "active" ? `${s.name} paused` : `${s.name} resumed`)}>
                    {s.status === "active" ? <Pause aria-hidden /> : <Play aria-hidden />}
                    {s.status === "active" ? `Pause ${s.name}` : `Resume ${s.name}`}
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy || locked} onClick={() => setEditing(s)}>
                    <Pencil aria-hidden /> Edit
                  </Button>
                  <Button variant="ghost" size="sm" disabled={busy || s.stats.started > 0}
                    title={s.stats.started > 0 ? "It has started for some leads: pause it instead." : undefined}
                    onClick={() => void act(() => deleteSubsequence(wsId, campaignId, s.id), `${s.name} deleted`)}>
                    <Trash2 aria-hidden /> Delete
                  </Button>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}

      {editing !== null && (
        <SubsequenceDialog
          initial={editing === "new" ? null : editing}
          onClose={() => setEditing(null)}
          onSave={async (body) => {
            if (editing === "new") await addSubsequence(wsId, campaignId, body)
            else await editSubsequence(wsId, campaignId, editing.id, body)
            toast.success(`${body.name} saved`)
            setEditing(null)
            list.reload()
          }}
        />
      )}
    </section>
  )
}

function SubsequenceDialog({ initial, onClose, onSave }: { initial: Subsequence | null; onClose: () => void; onSave: (body: SubsequenceInput) => Promise<void> }) {
  const [name, setName] = useState(initial?.name ?? "")
  const [trigger, setTrigger] = useState<SubsequenceTrigger>(initial?.trigger ?? "tag")
  const [tag, setTag] = useState<TriggerTag>(initial?.tag ?? "interested")
  const [aiTags, setAiTags] = useState(initial?.aiTags ?? false)
  const [phrase, setPhrase] = useState(initial?.phrase ?? "")
  const [keepGoing, setKeepGoing] = useState(initial?.continueOnReply ?? false)
  const [steps, setSteps] = useState(initial?.steps ?? [{ delayDays: 0, body: "" }])
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const title = initial ? `Edit ${initial.name}` : "Add subsequence"

  const save = async () => {
    if (!name.trim()) return setError("Name it.")
    if (trigger === "phrase" && phrase.trim().length < 2) return setError("Write the phrase a reply should contain.")
    if (steps.some((s) => !s.body.trim())) return setError("Every email needs a text.")
    setBusy(true)
    setError(null)
    try {
      await onSave({
        name: name.trim(), trigger, tag: trigger === "tag" ? tag : null, aiTags: trigger === "tag" ? aiTags : false,
        phrase: trigger === "phrase" ? phrase.trim() : null, continueOnReply: keepGoing, steps,
      })  // prettier-ignore
    } catch (e) {
      setError(errorText(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[90svh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{title}</DialogTitle>
          <DialogDescription>Its emails answer in the lead&apos;s thread from the lead&apos;s mailbox, inside the campaign&apos;s sending window.</DialogDescription>
        </DialogHeader>
        <div className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="sub-name">Name</Label>
            <Input id="sub-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="sub-trigger">Starts when</Label>
            <Select value={trigger} onValueChange={(v) => setTrigger(v as SubsequenceTrigger)}>
              <SelectTrigger id="sub-trigger" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {TRIGGERS.map((t) => (
                  <SelectItem key={t.value} value={t.value}>
                    {t.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          {trigger === "tag" && (
            <div className="space-y-2">
              <div className="space-y-1.5">
                <Label htmlFor="sub-tag">Tag</Label>
                <Select value={tag} onValueChange={(v) => setTag(v as TriggerTag)}>
                  <SelectTrigger id="sub-tag" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    {TAGS.map((t) => (
                      <SelectItem key={t} value={t}>
                        {TAG_LABEL[t]}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-start gap-2">
                <Checkbox id="sub-ai" checked={aiTags} onCheckedChange={(v) => setAiTags(v === true)} className="mt-0.5" />
                <div>
                  <Label htmlFor="sub-ai" className="text-[13px] font-normal">Also when the AI sets this tag</Label>
                  <p className="text-[12px] text-muted-foreground">Off: it starts only when a person sets the tag, so someone reads the reply first.</p>
                </div>
              </div>
            </div>
          )}
          {trigger === "phrase" && (
            <div className="space-y-1.5">
              <Label htmlFor="sub-phrase">Phrase</Label>
              <Input id="sub-phrase" value={phrase} maxLength={100} placeholder="next quarter" onChange={(e) => setPhrase(e.target.value)} />
              <p className="text-[12px] text-muted-foreground">Whole words, any capitals.</p>
            </div>
          )}
          <div className="flex items-center gap-2">
            <Checkbox id="sub-keep" checked={keepGoing} onCheckedChange={(v) => setKeepGoing(v === true)} />
            <Label htmlFor="sub-keep" className="text-[13px] font-normal">Keep going if they reply</Label>
          </div>
          <ol className="space-y-3">
            {steps.map((st, i) => (
              <li key={i} className="space-y-2 rounded-lg border p-3">
                <div className="flex items-end justify-between gap-2">
                  <div className="space-y-1">
                    <Label htmlFor={`sub-delay-${i}`} className="text-[12.5px]">
                      Days to wait before subsequence email {i + 1}
                    </Label>
                    <Input id={`sub-delay-${i}`} type="number" min={0} max={90} className="h-8 w-24 tabular-nums" value={st.delayDays}
                      onChange={(e) => setSteps(steps.map((s, j) => (j === i ? { ...s, delayDays: Math.max(0, Math.min(90, Number(e.target.value) || 0)) } : s)))} />
                  </div>
                  {steps.length > 1 && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>
                      <Trash2 aria-hidden /> Remove email {i + 1}
                    </Button>
                  )}
                </div>
                <Label htmlFor={`sub-body-${i}`} className="text-[12.5px]">
                  Text of subsequence email {i + 1}
                </Label>
                <Textarea id={`sub-body-${i}`} rows={4} value={st.body} onChange={(e) => setSteps(steps.map((s, j) => (j === i ? { ...s, body: e.target.value } : s)))} />
                <SpintaxCheck text={st.body} />
              </li>
            ))}
          </ol>
          {steps.length < 5 && (
            <Button type="button" variant="outline" size="sm" onClick={() => setSteps([...steps, { delayDays: 2, body: "" }])}>
              <Plus aria-hidden /> Add an email
            </Button>
          )}
          {error && (
            <p role="alert" className="text-[12.5px] text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save subsequence"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
