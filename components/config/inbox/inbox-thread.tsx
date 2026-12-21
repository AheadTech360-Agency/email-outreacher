"use client"

// The open conversation in the Master Inbox (specs/003-master-inbox US2–US5): every message oldest first with its full
// text, the header (mailbox · campaign, the lead's status), the tag, the housekeeping actions and the answer box.
import { useEffect, useRef, useState } from "react"
import { Archive, ArchiveRestore, ArrowLeft, Forward, Mail, Paperclip, ShieldOff, UserX } from "lucide-react"
import { toast } from "sonner"
import { AnswerBox } from "@/components/config/inbox/answer-box"
import { EmailFrame, EmailText } from "@/components/config/inbox/email-body"
import { ForwardDialog } from "@/components/config/inbox/forward-dialog"
import { TagMenu } from "@/components/config/inbox/tag-menu"
import { LoadError } from "@/components/config/load-error"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import {
  type ConversationDetail,
  type InboxMessage,
  type Tag,
  canManage,
  errorText,
  fetchConversation,
  removeLeadFromBlacklist,
  setConversationArchived,
  setConversationRead,
  setConversationTag,
  unsubscribeLead,
  useApi,
} from "@/lib/config-api"
import { useSession } from "@/lib/config-session"
import { cn } from "@/lib/utils"

const at = (iso: string) => new Date(iso).toLocaleString(undefined, { month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })

const RECEIVED_LABEL: Record<string, string> = {
  reply: "Reply",
  auto_reply: "Auto-reply",
  unsubscribe: "Asked to unsubscribe",
  bounce: "Delivery failed",
}

export function InboxThread({
  workspaceId,
  conversationId,
  onBack,
  onChanged,
}: {
  workspaceId: string
  conversationId: string
  onBack: () => void
  /** Something about the conversation changed (read, tag, archive…): the list loads again. */
  onChanged: () => void
}) {
  const { me } = useSession()
  const canWrite = me?.role === "sales" || canManage(me?.role)
  const thread = useApi<ConversationDetail>(() => fetchConversation(workspaceId, conversationId), [workspaceId, conversationId])
  const [busy, setBusy] = useState(false)
  const [forwarding, setForwarding] = useState<InboxMessage | null>(null)
  const [confirm, setConfirm] = useState<"unsubscribe" | "blacklist" | null>(null)
  const markedRead = useRef(false)

  // Opening it marks it read for the whole workspace (FR-006).
  const unread = thread.data?.conversation.unread
  useEffect(() => {
    if (!unread || !canWrite || markedRead.current) return
    markedRead.current = true
    setConversationRead(workspaceId, conversationId, true)
      .then(() => {
        thread.reload()
        onChanged()
      })
      .catch(() => {
        markedRead.current = false
      })
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [unread, canWrite, workspaceId, conversationId])

  const act = async (what: () => Promise<unknown>, done: string, after?: () => void) => {
    setBusy(true)
    try {
      await what()
      toast.success(done)
      thread.reload()
      onChanged()
      after?.()
    } catch (e) {
      toast.error("That didn't work", { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }

  if (thread.error && !thread.data) return <LoadError message={thread.error} onRetry={thread.reload} />
  if (!thread.data)
    return (
      <div className="space-y-3" aria-hidden>
        <Skeleton className="h-16 w-full rounded-lg" />
        <Skeleton className="h-40 w-full rounded-lg" />
        <Skeleton className="h-28 w-full rounded-lg" />
      </div>
    )

  const { conversation: c, header, messages, can, tagSetBy } = thread.data
  const lead = c.lead

  return (
    <section aria-label="Conversation" className="min-w-0 space-y-4">
      <Button variant="ghost" size="sm" onClick={onBack} className="-ml-2 lg:hidden">
        <ArrowLeft aria-hidden /> Back to the list
      </Button>

      <header className="space-y-3 rounded-lg border bg-card p-4">
        <div className="flex min-w-0 flex-wrap items-start justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <h2 className="truncate text-[16px] font-semibold">{lead.name}</h2>
            <p className="truncate text-[12.5px] text-muted-foreground">
              {lead.email}
              {lead.company && ` · ${lead.company}`}
            </p>
          </div>
          <span className="rounded-md bg-muted px-2 py-0.5 text-[12px] text-muted-foreground">{header.leadStatus}</span>
        </div>
        <p className="text-[13px]">
          <Mail className="mr-1.5 inline size-3.5 align-[-2px] text-muted-foreground" aria-hidden />
          {`${header.mailbox ?? "Mailbox removed"} · ${header.campaign}`}
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <TagMenu tag={c.tag} setBy={tagSetBy} disabled={!canWrite || busy}
            onChange={(t: Tag) => void act(() => setConversationTag(workspaceId, c.id, t), "Tag changed")} />
          {canWrite && (
            <div className="flex flex-wrap gap-1.5">
              <Button variant="outline" size="sm" disabled={busy}
                onClick={() => void act(() => setConversationRead(workspaceId, c.id, false), "Marked unread", () => (markedRead.current = true))}>
                Mark unread
              </Button>
              <Button variant="outline" size="sm" disabled={busy}
                onClick={() => void act(() => setConversationArchived(workspaceId, c.id, !c.archived), c.archived ? "Moved back to the inbox" : "Archived")}>
                {c.archived ? <ArchiveRestore aria-hidden /> : <Archive aria-hidden />}
                {c.archived ? "Unarchive" : "Archive"}
              </Button>
              <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirm("unsubscribe")}>
                <UserX aria-hidden /> Unsubscribe
              </Button>
              {can.removeFromBlacklist && (
                <Button variant="outline" size="sm" disabled={busy} onClick={() => setConfirm("blacklist")}>
                  <ShieldOff aria-hidden /> Remove from blacklist
                </Button>
              )}
            </div>
          )}
        </div>
      </header>

      <ol className="space-y-3">
        {messages.map((m) => (
          <li key={m.id}>
            <MessageCard message={m} leadName={lead.name} canForward={canWrite && m.kind !== "forward" && !header.mailboxGone} onForward={() => setForwarding(m)} />
          </li>
        ))}
      </ol>

      <AnswerBox
        workspaceId={workspaceId}
        conversationId={c.id}
        mailbox={header.mailbox}
        blocked={can.answer ? null : can.answerReason}
        canWrite={canWrite}
        onSent={() => {
          toast.success(`Answer sent to ${lead.email}`)
          thread.reload()
          onChanged()
        }}
      />

      <ForwardDialog workspaceId={workspaceId} conversationId={c.id} message={forwarding} mailbox={header.mailbox}
        onClose={() => setForwarding(null)} onSent={() => { thread.reload(); onChanged() }} />

      <AlertDialog open={confirm !== null} onOpenChange={(open) => !open && setConfirm(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{confirm === "blacklist" ? `Remove ${lead.email} from the blacklist?` : `Unsubscribe ${lead.name}?`}</AlertDialogTitle>
            <AlertDialogDescription>
              {confirm === "blacklist"
                ? "Their own address comes off the do-not-contact list. Their stopped campaigns stay stopped; a domain entry for their company stays too."
                : `${lead.email} goes on the do-not-contact list and every campaign of theirs stops. No campaign will email them again.`}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              className={cn(confirm === "unsubscribe" && "bg-destructive text-white hover:bg-destructive/90")}
              onClick={() => {
                const which = confirm
                setConfirm(null)
                if (which === "unsubscribe") void act(() => unsubscribeLead(workspaceId, c.id), `${lead.name} is unsubscribed`)
                else if (which === "blacklist") void act(() => removeLeadFromBlacklist(workspaceId, c.id), `${lead.email} is off the blacklist`)
              }}
            >
              {confirm === "blacklist" ? "Remove from blacklist" : `Unsubscribe ${lead.name}`}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  )
}

function MessageCard({ message: m, leadName, canForward, onForward }: { message: InboxMessage; leadName: string; canForward: boolean; onForward: () => void }) {
  const [quoted, setQuoted] = useState(false)
  const ours = m.kind !== "received"
  const who =
    m.kind === "sent" && m.subsequence ? `${m.subsequence} · email ${m.step ?? ""} from ${m.from}`
    : m.kind === "sent" ? `Email ${m.step ?? ""}${m.variant ? ` · ${m.variant}` : ""} from ${m.from}`.replace("  ", " ")
    : m.kind === "answer" ? `Answer from ${m.from}${m.sentBy ? ` · sent by ${m.sentBy.name}` : ""}`
    : m.kind === "forward" ? `Forwarded to ${m.to}${m.sentBy ? ` by ${m.sentBy.name}` : ""}`
    : `${leadName} · ${RECEIVED_LABEL[m.type ?? "reply"] ?? "Reply"}`  // prettier-ignore
  return (
    <article className={cn("min-w-0 space-y-2 rounded-lg border p-3", ours ? "bg-muted/40" : "bg-card", m.kind === "forward" && "border-dashed")}>
      <div className="flex min-w-0 flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
        <p className="min-w-0 truncate text-[12.5px] font-medium">{who}</p>
        <time dateTime={m.at} className="flex-none text-[12px] text-muted-foreground tabular-nums">
          {at(m.at)}
        </time>
      </div>
      {m.subject && <p className="text-[13px] font-medium">{m.subject}</p>}
      {m.kind === "forward" ? (
        <div className="space-y-1 text-[12.5px] text-muted-foreground">
          {m.note && <p className="whitespace-pre-wrap text-foreground">{m.note}</p>}
          {m.listed && <p>That address is on the do-not-contact list; it was sent anyway, as it isn&apos;t outreach.</p>}
        </div>
      ) : m.html ? (
        <EmailFrame html={m.html} title={m.subject || "Email"} />
      ) : (
        <EmailText text={m.body} className="text-[13.5px] leading-relaxed break-words whitespace-pre-wrap" />
      )}
      {(!m.fullTextKept || m.truncated || m.attachments) && (
        <ul className="space-y-0.5 text-[12px] text-muted-foreground">
          {!m.fullTextKept && <li>The full text wasn&apos;t kept for answers from before the Master Inbox; this is its start.</li>}
          {m.truncated && <li>Cut at 100 kB: the rest is in the mailbox itself.</li>}
          {m.attachments && (
            <li>
              <Paperclip className="mr-1 inline size-3 align-[-1px]" aria-hidden />
              Attachments not shown.
            </li>
          )}
        </ul>
      )}
      <div className="flex flex-wrap items-center gap-1.5">
        {m.quoted && !m.html && (
          <Button variant="ghost" size="sm" className="-ml-2 h-7 px-2 text-[12px]" aria-expanded={quoted} onClick={() => setQuoted((q) => !q)}>
            {quoted ? "Hide quoted text" : "Show quoted text"}
          </Button>
        )}
        {canForward && (
          <Button variant="ghost" size="sm" className="h-7 px-2 text-[12px]" onClick={onForward}>
            <Forward aria-hidden /> Forward
          </Button>
        )}
      </div>
      {m.quoted && quoted && !m.html && (
        <blockquote className="border-l-2 pl-3 text-[12.5px] whitespace-pre-wrap text-muted-foreground">
          <EmailText text={m.quoted} />
        </blockquote>
      )}
    </article>
  )
}
