"use client"

import { Blacklist, BounceList } from "@/components/config/lists"
import { Page } from "@/components/config/shell"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { canManage } from "@/lib/config-api"
import { useSession } from "@/lib/config-session"

export default function ListsPage() {
  const { workspaceId, me } = useSession()
  const manager = canManage(me?.role)
  return (
    <Page title="Lists" description="Addresses no campaign will ever email: the ones that bounced, and the ones that must not be contacted.">
      {workspaceId && (
        <Tabs defaultValue="bounces">
          <TabsList>
            <TabsTrigger value="bounces">Bounce list</TabsTrigger>
            <TabsTrigger value="blacklist">Blacklist</TabsTrigger>
          </TabsList>
          <TabsContent value="bounces" className="mt-4">
            <BounceList workspaceId={workspaceId} manager={manager} />
          </TabsContent>
          <TabsContent value="blacklist" className="mt-4">
            <Blacklist workspaceId={workspaceId} manager={manager} />
          </TabsContent>
        </Tabs>
      )}
    </Page>
  )
}
