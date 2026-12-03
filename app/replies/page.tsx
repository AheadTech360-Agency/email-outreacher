"use client"

import { Inbox } from "lucide-react"
import { PageHeader } from "@/components/page-header"
import { Button } from "@/components/ui/button"

/** The sending dashboard's address (as in the sidebar): its Master Inbox holds every reply now. */
const SENDING_URL = process.env.NEXT_PUBLIC_CONFIG_URL || "/config"

// Replies came from CheapSequencer's inbox. Coldbrew sends on its own now (specs/010-coldbrew-own-sending), and every
// reply, bounce and unsubscribe lands in the Master Inbox, where they're answered too. components/replies is kept.
export default function RepliesPage() {
  return (
    <>
      <PageHeader title="Replies" description="Leads who wrote back to a Coldbrew campaign." />
      <div className="px-4 pb-10 md:px-8">
        <div className="flex max-w-xl flex-col items-start gap-3 rounded-xl border p-5">
          <p className="text-sm text-muted-foreground">
            Replies now live in the Master Inbox of Coldbrew Sending: every reply, with its tag, and you can answer from there. Leads who reply stop
            getting emails at once.
          </p>
          <Button asChild size="sm">
            <a href={`${SENDING_URL.replace(/\/$/, "")}/inbox`}>
              <Inbox /> Open the Master Inbox
            </a>
          </Button>
        </div>
      </div>
    </>
  )
}
