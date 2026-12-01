"use client"

// Tags on a mailbox (specs/002-sending-rules US6): labels a campaign can choose its mailboxes by.
import { useState } from "react"
import { toast } from "sonner"
import { TagInput } from "@/components/tag-input"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Label } from "@/components/ui/label"
import { type Sender, errorText, setSenderTags } from "@/lib/config-api"

export function TagChips({ tags }: { tags: string[] }) {
  if (!tags.length) return null
  return (
    <span className="mt-1 flex flex-wrap gap-1">
      {tags.map((t) => (
        <span key={t} className="rounded-md border px-1.5 py-0.5 text-[11.5px] leading-4 text-muted-foreground">
          {t}
        </span>
      ))}
    </span>
  )
}

export function TagsDialog({ wsId, sender, onClose, onSaved }: { wsId: string; sender: Sender | null; onClose: () => void; onSaved: (s: Sender) => void }) {
  const [tags, setTags] = useState<string[]>(sender?.tags ?? [])
  const [busy, setBusy] = useState(false)
  const save = async () => {
    if (!sender) return
    setBusy(true)
    try {
      const saved = await setSenderTags(wsId, sender.id, tags)
      toast.success(`Saved tags for ${sender.fromEmail}`)
      onSaved(saved)
    } catch (e) {
      toast.error("Couldn't save the tags", { description: errorText(e) })
    } finally {
      setBusy(false)
    }
  }
  return (
    <Dialog open={!!sender} onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Tags for {sender?.fromEmail}</DialogTitle>
          <DialogDescription>Campaigns that send from a tag pick this mailbox up for leads added from now on.</DialogDescription>
        </DialogHeader>
        <div className="space-y-1.5">
          <Label htmlFor="mailbox-tags">Tags</Label>
          <TagInput id="mailbox-tags" value={tags} onChange={setTags} placeholder="batch-nov, agency-a" />
          <p className="text-[12.5px] text-muted-foreground">Up to 10, separated by commas or Enter.</p>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            Cancel
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Saving…" : "Save tags"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
