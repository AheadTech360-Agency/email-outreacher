"use client"

// Answering a conversation from the Master Inbox (specs/003-master-inbox US3): plain text, sent from the mailbox the
// lead was emailed from, in the same thread. The draft is kept for this browser tab until it's sent, so a refused
// answer (or a reload) never loses what was written.
import { useState } from "react"
import { Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { type ConversationRow, type InboxMessage, answerConversation, errorText } from "@/lib/config-api"

const draftKey = (id: string) => `coldbrew:inbox-draft:${id}`

function readDraft(id: string): string {
  try {
    return sessionStorage.getItem(draftKey(id)) ?? ""
  } catch {
    return ""
  }
}

function writeDraft(id: string, text: string): void {
  try {
    if (text) sessionStorage.setItem(draftKey(id), text)
    else sessionStorage.removeItem(draftKey(id))
  } catch {
    // Storage blocked: the draft lives only on screen.
  }
}

export function AnswerBox({
  workspaceId,
  conversationId,
  mailbox,
  blocked,
  canWrite,
  onSent,
}: {
  workspaceId: string
  conversationId: string
  mailbox: string | null
  /** Why an answer can't go right now (the mailbox, a list…), or null. */
  blocked: string | null
  /** Sales, Management and admins answer. */
  canWrite: boolean
  onSent: (message: InboxMessage, conversation: ConversationRow) => void
}) {
  // Mounted in the browser once the conversation has loaded, and again for each conversation (the thread is keyed by it).
  const [text, setText] = useState(() => readDraft(conversationId))
  const [sending, setSending] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const change = (value: string) => {
    setText(value)
    writeDraft(conversationId, value)
    if (error) setError(null)
  }

  const send = async () => {
    if (!text.trim()) {
      setError("Write an answer first.")
      return
    }
    setSending(true)
    setError(null)
    try {
      const out = await answerConversation(workspaceId, conversationId, text)
      writeDraft(conversationId, "")
      setText("")
      onSent(out.message, out.conversation)
    } catch (e) {
      setError(errorText(e))
    } finally {
      setSending(false)
    }
  }

  if (!canWrite) return null
  return (
    <section aria-label="Answer" className="space-y-2 rounded-lg border bg-card p-3">
      <Label htmlFor={`answer-${conversationId}`} className="text-[13px]">
        Your answer
      </Label>
      <Textarea
        id={`answer-${conversationId}`}
        value={text}
        onChange={(e) => change(e.target.value)}
        rows={5}
        className="min-h-28 text-[13.5px]"
        onKeyDown={(e) => {
          if ((e.metaKey || e.ctrlKey) && e.key === "Enter") void send()
        }}
      />
      {blocked && !error && <p className="text-[12.5px] text-muted-foreground">{blocked}</p>}
      {error && (
        <p role="alert" className="text-[12.5px] text-destructive">
          {error} Your text is still here.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[12px] text-muted-foreground">
          {mailbox ? `Sends from ${mailbox}, in the same thread, with its signature.` : "The mailbox this lead was emailed from is gone."}
        </span>
        <Button size="sm" onClick={() => void send()} disabled={sending || text.trim() === ""}>
          <Send aria-hidden />
          {sending ? "Sending…" : "Send answer"}
        </Button>
      </div>
    </section>
  )
}
