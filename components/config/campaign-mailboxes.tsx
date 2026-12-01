"use client"

// A campaign's "Email accounts" (specs/002-sending-rules US6): the mailboxes it sends from, by tag (any selected tag;
// mailboxes tagged later join automatically) plus ones picked individually. Nothing chosen: every connected mailbox.
import { RulesSection } from "@/components/config/campaign-rules"
import { SenderStatusPill } from "@/components/config/sender-status"
import { Checkbox } from "@/components/ui/checkbox"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { type CampaignMailboxes, fetchSenderTags, fetchSenders, useApi } from "@/lib/config-api"
import { useSession } from "@/lib/config-session"
import { cn } from "@/lib/utils"

export function CampaignMailboxPicker({ value, disabled, onChange }: { value: CampaignMailboxes; disabled?: boolean; onChange: (next: CampaignMailboxes) => void }) {
  const { workspaceId } = useSession()
  const senders = useApi(() => (workspaceId ? fetchSenders(workspaceId) : Promise.resolve([])), [workspaceId])
  const tags = useApi(() => (workspaceId ? fetchSenderTags(workspaceId) : Promise.resolve([])), [workspaceId])
  const sending = (senders.data ?? []).filter((s) => s.pool === "sending")
  const chose = value.tags.length > 0 || value.senderIds.length > 0
  const inUse = sending.filter((s) => !chose || s.tags.some((t) => value.tags.includes(t)) || value.senderIds.includes(s.id))

  const toggleTag = (t: string) =>
    onChange({ ...value, tags: value.tags.includes(t) ? value.tags.filter((x) => x !== t) : [...value.tags, t].sort() })
  const toggleSender = (id: string, on: boolean) =>
    onChange({ ...value, senderIds: on ? [...new Set([...value.senderIds, id])] : value.senderIds.filter((x) => x !== id) })

  return (
    <RulesSection title="Email accounts" description="Which mailboxes this campaign sends from. Nothing chosen: every connected sending mailbox.">
      <div className="space-y-1.5">
        <p className="text-[13.5px] font-medium">Add by tag</p>
        <p className="text-[12.5px] text-muted-foreground">Match any selected tag. Mailboxes tagged later join automatically.</p>
        {(tags.data ?? []).length === 0 ? (
          <p className="text-[12.5px] text-muted-foreground">No tags yet: add them to mailboxes under Sending accounts.</p>
        ) : (
          <div className="flex flex-wrap gap-1.5" role="group" aria-label="Mailbox tags">
            {(tags.data ?? []).map((t) => {
              const on = value.tags.includes(t)
              return (
                <button key={t} type="button" aria-pressed={on} disabled={disabled} onClick={() => toggleTag(t)}
                  className={cn("h-8 rounded-md border px-2.5 text-[13px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                    on ? "border-primary bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted")}>
                  {t}
                </button>
              )
            })}
          </div>
        )}
      </div>
      <div className="overflow-x-auto rounded-lg border">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead className="w-10"><span className="sr-only">Picked</span></TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Tags</TableHead>
              <TableHead>Status</TableHead>
              <TableHead className="text-right">Outbound / day</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {sending.map((s) => {
              const used = inUse.includes(s)
              return (
                <TableRow key={s.id} className={used ? undefined : "opacity-60"}>
                  <TableCell>
                    <Checkbox aria-label={`Send from ${s.fromEmail}`} checked={value.senderIds.includes(s.id)} disabled={disabled}
                      onCheckedChange={(v) => toggleSender(s.id, v === true)} />
                  </TableCell>
                  <TableCell className="font-medium">{s.fromEmail}</TableCell>
                  <TableCell className="text-muted-foreground">{s.tags.join(", ") || "—"}</TableCell>
                  <TableCell><SenderStatusPill status={s.status} /></TableCell>
                  <TableCell className="text-right tabular-nums">{s.dailyLimit}</TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      </div>
      <p className="text-[12.5px] text-muted-foreground" data-testid="mailboxes-in-use">
        Sends from {inUse.length} {inUse.length === 1 ? "mailbox" : "mailboxes"}
        {inUse.length ? `: ${inUse.map((s) => s.fromEmail).join(", ")}` : ""}.
      </p>
    </RulesSection>
  )
}
