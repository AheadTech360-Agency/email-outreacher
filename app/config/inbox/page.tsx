"use client"

// The Master Inbox (specs/003-master-inbox): the list on the left, the open conversation on the right (?c=<id>).
// On phones one of the two fills the screen.
import { Suspense, useCallback, useState } from "react"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { MessagesSquare } from "lucide-react"
import { InboxList } from "@/components/config/inbox/inbox-list"
import { InboxThread } from "@/components/config/inbox/inbox-thread"
import type { InboxView, Tag } from "@/lib/config-api"
import { Page } from "@/components/config/shell"
import { useSession } from "@/lib/config-session"
import { cn } from "@/lib/utils"

export default function InboxPage() {
  return (
    <Suspense>
      <Inbox />
    </Suspense>
  )
}

function Inbox() {
  const { workspaceId } = useSession()
  const params = useSearchParams()
  const router = useRouter()
  const pathname = usePathname()
  const selected = params.get("c")
  // Starting filters from the URL (?view=&tag=&campaignId=), as the Analytics page's Tags view links here.
  const [initial] = useState(() => startingFilters(params))
  const [refreshKey, setRefreshKey] = useState(0)
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), [])
  const open = (id: string | null) => router.replace(id ? `${pathname}?c=${id}` : pathname, { scroll: false })

  return (
    <Page title="Master Inbox" description="Every answer to your campaigns in one place. Smart shows the replies that still need someone.">
      {workspaceId && (
        <div className="grid min-w-0 gap-6 lg:grid-cols-[minmax(320px,400px)_minmax(0,1fr)]">
          <div className={cn("min-w-0", selected && "hidden lg:block")}>
            <InboxList workspaceId={workspaceId} selectedId={selected} onSelect={(row) => open(row.id)} refreshKey={refreshKey} initial={initial} />
          </div>
          <div className={cn("min-w-0", !selected && "hidden lg:block")}>
            {selected ? (
              <InboxThread key={selected} workspaceId={workspaceId} conversationId={selected} onBack={() => open(null)} onChanged={refresh} />
            ) : (
              <section className="flex h-full min-h-64 flex-col items-center justify-center rounded-lg border border-dashed px-6 py-10 text-center">
                <MessagesSquare className="size-5 text-muted-foreground" aria-hidden />
                <p className="mt-2 text-[13.5px] text-muted-foreground">Pick a conversation to read it.</p>
              </section>
            )}
          </div>
        </div>
      )}
    </Page>
  )
}

const VIEWS: InboxView[] = ["smart", "nonwarmup", "all"]
const TAGS: Tag[] = ["interested", "not_interested", "neutral", "out_of_office", "unsubscribe"]

function startingFilters(params: URLSearchParams): { view?: InboxView; tag?: Tag; campaignId?: string } {
  const view = params.get("view") as InboxView | null
  const tag = params.get("tag") as Tag | null
  const campaignId = params.get("campaignId")
  return {
    view: view && VIEWS.includes(view) ? view : undefined,
    tag: tag && TAGS.includes(tag) ? tag : undefined,
    campaignId: campaignId && /^[0-9a-f-]{36}$/i.test(campaignId) ? campaignId : undefined,
  }
}
