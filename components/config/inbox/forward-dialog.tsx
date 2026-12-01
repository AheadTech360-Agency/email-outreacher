"use client"

// Forwarding one message of a conversation (specs/003-master-inbox US5): a new email from the conversation's mailbox
// with the message's text, to one address, with an optional note.
import { useState } from "react"
import { toast } from "sonner"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { type InboxMessage, errorText, forwardMessage } from "@/lib/config-api"

const ADDRESS = /^[^@\s<>,]+@[^@\s<>,]+\.[^@\s<>,]+$/

export function ForwardDialog({
  workspaceId,
  conversationId,
  message,
  mailbox,
  onClose,
  onSent,
}: {
  workspaceId: string
  conversationId: string
  message: InboxMessage | null
  mailbox: string | null
  onClose: () => void
  onSent: () => void
}) {
  const [to, setTo] = useState("")
  const [note, setNote] = useState("")
  const [toError, setToError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)

  const check = (value: string) => (ADDRESS.test(value.trim()) ? null : "Enter one email address, like name@company.com.")

  const close = () => {
    setTo("")
    setNote("")
    setToError(null)
    setError(null)
    onClose()
  }

  const send = async () => {
    const problem = check(to)
    setToError(problem)
    if (problem || !message || message.kind === "forward") return
    setSending(true)
    setError(null)
    try {
      const out = await forwardMessage(workspaceId, conversationId, { kind: message.kind, id: message.id }, to.trim(), note)
      toast.success(`Forwarded to ${to.trim()}`, {
        description: out.message.listed ? "That address is on the do-not-contact list; it was sent anyway, as it isn't outreach." : undefined,
      })
      close()
      onSent()
    } catch (e) {
      setError(errorText(e))
    } finally {
      setSending(false)
    }
  }

  return (
    <Dialog open={message !== null} onOpenChange={(open) => !open && close()}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Forward this message</DialogTitle>
          <DialogDescription>
            {mailbox ? `It goes from ${mailbox} as a new email, with the message's text.` : "This conversation's mailbox is gone."}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3">
          <div className="space-y-1.5">
            <Label htmlFor="forward-to">Forward to</Label>
            <Input
              id="forward-to"
              type="email"
              value={to}
              onChange={(e) => {
                setTo(e.target.value)
                if (toError) setToError(null)
              }}
              onBlur={() => to && setToError(check(to))}
              aria-invalid={toError ? true : undefined}
              aria-describedby={toError ? "forward-to-error" : undefined}
              placeholder="name@company.com"
            />
            {toError && (
              <p id="forward-to-error" className="text-[12.5px] text-destructive">
                {toError}
              </p>
            )}
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="forward-note">Note (optional)</Label>
            <Textarea id="forward-note" value={note} onChange={(e) => setNote(e.target.value)} rows={3} maxLength={2000} />
          </div>
          {error && (
            <p role="alert" className="text-[12.5px] text-destructive">
              {error}
            </p>
          )}
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={close}>
            Cancel
          </Button>
          <Button onClick={() => void send()} disabled={sending || !mailbox}>
            {sending ? "Forwarding…" : "Forward message"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
