"use client"

// The workspace's team (specs/008-security-team US4): everyone sees it; admins add people, change roles and deactivate,
// through Coldbrew's existing user management and its rules (no own role change, the last admin kept).
import { useState, type FormEvent } from "react"
import { UserPlus } from "lucide-react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import { when } from "@/components/config/security/sessions"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Skeleton } from "@/components/ui/skeleton"
import { type TeamMember, addTeamMember, changeTeamMember, errorText, fetchTeam, useApi } from "@/lib/config-api"

const ROLE: Record<TeamMember["role"], string> = { admin: "Admin", management: "Management", sales: "Sales", prospector: "Prospector" }
const STATUS: Record<TeamMember["status"], string> = { active: "Active", invited: "Invited", deactivated: "Deactivated" }

export function TeamPanel({ wsId, admin, myEmail }: { wsId: string; admin: boolean; myEmail: string | undefined }) {
  const team = useApi(() => fetchTeam(wsId), [wsId])
  const [form, setForm] = useState({ name: "", email: "", role: "sales", password: "" })
  const [busy, setBusy] = useState(false)

  const run = async (go: () => Promise<unknown>, done: string) => {
    setBusy(true)
    try {
      await go()
      toast.success(done)
      team.reload()
      return true
    } catch (e) {
      toast.error("Couldn't change the team", { description: errorText(e) })
      return false
    } finally {
      setBusy(false)
    }
  }

  const add = async (e: FormEvent) => {
    e.preventDefault()
    if (await run(() => addTeamMember(wsId, form), `Added ${form.email}`)) setForm({ name: "", email: "", role: "sales", password: "" })
  }

  if (team.error && !team.data) return <LoadError message={team.error} onRetry={team.reload} />
  if (!team.data) return <Skeleton className="h-40 w-full rounded-xl" />
  return (
    <section className="space-y-5" aria-label="Team">
      {!admin && <p className="text-[13.5px] text-muted-foreground">Only an admin can add people or change roles.</p>}
      <table className="w-full text-[13.5px]" aria-label="Team members">
        <thead>
          <tr className="border-b text-left text-[12.5px] text-muted-foreground">
            <th className="py-2 font-medium">Person</th>
            <th className="py-2 font-medium">Role</th>
            <th className="py-2 font-medium">Status</th>
            <th className="py-2 font-medium">Last active</th>
            {admin && <th className="py-2"><span className="sr-only">Actions</span></th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {team.data.map((m) => {
            const me = m.email === myEmail
            return (
              <tr key={m.id}>
                <td className="py-2.5">
                  <p className="font-medium">{m.name}</p>
                  <p className="text-[12.5px] text-muted-foreground">{m.email}</p>
                </td>
                <td className="py-2.5">
                  {admin && !me ? (
                    <select aria-label={`Role of ${m.email}`} className="rounded-md border bg-background px-2 py-1 text-[13px]" value={m.role} disabled={busy}
                      onChange={(e) => void run(() => changeTeamMember(wsId, m.id, { role: e.target.value }), `${m.email} is now ${ROLE[e.target.value as TeamMember["role"]]}`)}>
                      {Object.entries(ROLE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  ) : (
                    ROLE[m.role]
                  )}
                </td>
                <td className="py-2.5">{STATUS[m.status]}</td>
                <td className="py-2.5 text-muted-foreground">{when(m.lastActiveAt)}</td>
                {admin && (
                  <td className="py-2.5 text-right">
                    {!me && (
                      <Button size="sm" variant="ghost" disabled={busy}
                        onClick={() => void run(() => changeTeamMember(wsId, m.id, { status: m.status === "deactivated" ? "active" : "deactivated" }),
                          m.status === "deactivated" ? `${m.email} can sign in again` : `${m.email} can no longer sign in`)}>
                        {m.status === "deactivated" ? "Reactivate" : "Deactivate"}
                      </Button>
                    )}
                  </td>
                )}
              </tr>
            )
          })}
        </tbody>
      </table>

      {admin && (
        <form onSubmit={(e) => void add(e)} className="space-y-3 rounded-xl border px-4 py-4" aria-label="Add a person">
          <p className="text-[14px] font-semibold">Add a person</p>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="space-y-1.5"><Label htmlFor="team-name">Name</Label>
              <Input id="team-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="team-email">Email</Label>
              <Input id="team-email" type="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></div>
            <div className="space-y-1.5"><Label htmlFor="team-role">Role</Label>
              <select id="team-role" className="h-9 w-full rounded-md border bg-background px-2 text-[13.5px]" value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })}>
                {Object.entries(ROLE).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select></div>
            <div className="space-y-1.5"><Label htmlFor="team-password">First password</Label>
              <Input id="team-password" type="password" minLength={12} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} />
              <p className="text-[12px] text-muted-foreground">12 characters or more. Pass it on to them; they can change it after signing in.</p></div>
          </div>
          <Button type="submit" disabled={busy}><UserPlus /> Add person</Button>
        </form>
      )}
    </section>
  )
}
