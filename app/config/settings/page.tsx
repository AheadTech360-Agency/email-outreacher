"use client"

import { useState, type FormEvent, type ReactNode } from "react"
import { toast } from "sonner"
import { LoadError } from "@/components/config/load-error"
import { ApiKeysPanel } from "@/components/config/security/api-keys"
import { SessionsPanel } from "@/components/config/security/sessions"
import { TeamPanel } from "@/components/config/security/team"
import { WebhooksPanel } from "@/components/config/security/webhooks"
import { Page } from "@/components/config/shell"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Skeleton } from "@/components/ui/skeleton"
import { Switch } from "@/components/ui/switch"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { type OwnSettings, type OwnSettingsOut, canManage, errorText, fetchOwnSettings, saveOwnSettings, useApi, warmupTargetToAll } from "@/lib/config-api"
import { useSession } from "@/lib/config-session"
import { cn } from "@/lib/utils"

const ZONES = [
  ["America/New_York", "Eastern (New York)"],
  ["America/Chicago", "Central (Chicago)"],
  ["America/Denver", "Mountain (Denver)"],
  ["America/Phoenix", "Arizona (Phoenix)"],
  ["America/Los_Angeles", "Pacific (Los Angeles)"],
  ["UTC", "UTC"],
] as const
const DAYS = [[1, "Mon"], [2, "Tue"], [3, "Wed"], [4, "Thu"], [5, "Fri"], [6, "Sat"], [7, "Sun"]] as const

const TABS = ["sending", "security", "team", "api", "webhooks"] as const
type Tab = (typeof TABS)[number]

export default function SettingsPage() {
  const { workspaceId, me } = useSession()
  const admin = me?.role === "admin"
  // From the address (?tab=security): a link can open a tab. Admin-only tabs fall back to Sending for others.
  const [tab, setTab] = useState<Tab>(() => {
    const asked = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("tab") : null
    return (TABS as readonly string[]).includes(asked ?? "") ? (asked as Tab) : "sending"
  })
  const shown: Tab = !admin && (tab === "api" || tab === "webhooks") ? "sending" : tab
  return (
    <Page title="Settings" description="Sending limits and warm-up for this workspace, where you're signed in, the team, and (for admins) API keys and webhooks.">
      <Tabs value={shown} onValueChange={(v) => setTab(v as Tab)}>
        <TabsList className="h-auto max-w-full flex-wrap justify-start">
          <TabsTrigger value="sending">Sending</TabsTrigger>
          <TabsTrigger value="security">Security</TabsTrigger>
          <TabsTrigger value="team">Team</TabsTrigger>
          {admin && <TabsTrigger value="api">API</TabsTrigger>}
          {admin && <TabsTrigger value="webhooks">Webhooks</TabsTrigger>}
        </TabsList>
        <TabsContent value="sending" className="pt-4"><SendingSettings /></TabsContent>
        <TabsContent value="security" className="pt-4">{workspaceId && <SessionsPanel wsId={workspaceId} />}</TabsContent>
        <TabsContent value="team" className="pt-4">{workspaceId && <TeamPanel wsId={workspaceId} admin={admin} myEmail={me?.email} />}</TabsContent>
        {admin && <TabsContent value="api" className="pt-4">{workspaceId && <ApiKeysPanel wsId={workspaceId} />}</TabsContent>}
        {admin && <TabsContent value="webhooks" className="pt-4">{workspaceId && <WebhooksPanel wsId={workspaceId} />}</TabsContent>}
      </Tabs>
    </Page>
  )
}

function SendingSettings() {
  const { workspaceId } = useSession()
  const settings = useApi(() => (workspaceId ? fetchOwnSettings(workspaceId) : Promise.resolve(null)), [workspaceId])
  return (
    <>
      {settings.error && !settings.data ? (
        <LoadError message={settings.error} onRetry={settings.reload} />
      ) : !settings.data || !workspaceId ? (
        <div className="space-y-4">
          <Skeleton className="h-64 w-full rounded-xl" />
          <Skeleton className="h-80 w-full rounded-xl" />
        </div>
      ) : (
        <SettingsForm key={JSON.stringify(settings.data)} wsId={workspaceId} initial={settings.data} onSaved={settings.setData} />
      )}
    </>
  )
}

function SettingsForm({ wsId, initial, onSaved }: { wsId: string; initial: OwnSettingsOut; onSaved: (s: OwnSettingsOut) => void }) {
  const { me } = useSession()
  const manager = canManage(me?.role)
  const [v, setV] = useState<OwnSettings>(initial)
  const [cap, setCap] = useState(initial.workspaceDailyCap === null ? "" : String(initial.workspaceDailyCap))
  const [warmCap, setWarmCap] = useState(initial.warmupWorkspaceDailyCap === null ? "" : String(initial.warmupWorkspaceDailyCap))
  const [applyAll, setApplyAll] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const set = <K extends keyof OwnSettings>(key: K, value: OwnSettings[K]) => setV((cur) => ({ ...cur, [key]: value }))
  const num = (key: keyof OwnSettings) => (e: React.ChangeEvent<HTMLInputElement>) => set(key, Number(e.target.value.replace(/\D/g, "") || 0) as never)
  // Unsaved changes: what's on screen against what was loaded, compared field by field (the live switches aren't settings).
  const current: OwnSettings = { ...v, workspaceDailyCap: cap ? Number(cap) : null, warmupWorkspaceDailyCap: warmCap ? Number(warmCap) : null }
  const dirty = applyAll || (Object.keys(current) as (keyof OwnSettings)[]).some((k) => JSON.stringify(current[k]) !== JSON.stringify(initial[k]))

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    if (busy) return
    if (v.minGapMinutes > v.maxGapMinutes) return setError("The shortest gap between sends can't be longer than the longest.")
    if (v.warmupStart >= v.warmupEnd) return setError("The warm-up window must start before it ends.")
    if (!v.warmupDays.length) return setError("Pick at least one day for warm-up.")
    if (v.linkedinDailyInvites > v.linkedinWeeklyInvites) return setError("LinkedIn connection requests a day can't be more than a week.")
    if (v.socialMinGapMinutes > v.socialMaxGapMinutes) return setError("The shortest gap between LinkedIn and Instagram actions can't be longer than the longest.")
    setError(null)
    setBusy(true)
    try {
      const saved = await saveOwnSettings(wsId, current)
      let note = "The next sending and warm-up run uses them."
      if (applyAll) {
        const { updated } = await warmupTargetToAll(wsId, current.warmupDefaultTarget)
        note = `${updated} warming ${updated === 1 ? "mailbox is" : "mailboxes are"} now set to ${current.warmupDefaultTarget} warm-up emails a day.`
      }
      onSaved(saved)
      toast.success("Settings saved", { description: note })
    } catch (err) {
      setError(errorText(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <form onSubmit={submit} noValidate className="space-y-6">
      <Card
        title="Sending"
        live={initial.sendingLive}
        liveName="OWN_SENDING_LIVE"
        aside={
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <Switch checked={!v.sendingPaused} disabled={!manager} onCheckedChange={(on) => set("sendingPaused", !on)} />
            {v.sendingPaused ? "Paused" : "On"}
          </label>
        }
      >
        {v.sendingPaused && <p className="text-[13px] text-warning">Every campaign in this workspace is held: nothing is sent until you turn this back on.</p>}
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="default-limit" label="Campaign emails a day, per sending mailbox" hint="For new sending mailboxes. Each one can be changed on its own.">
            <Input id="default-limit" inputMode="numeric" value={String(v.defaultDailyLimit)} disabled={!manager} onChange={num("defaultDailyLimit")} />
          </Field>
          <Field id="cap" label="Workspace daily cap" hint="All mailboxes together. Empty: no cap.">
            <Input id="cap" inputMode="numeric" placeholder="No cap" value={cap} disabled={!manager} onChange={(e) => setCap(e.target.value.replace(/\D/g, ""))} />
          </Field>
          <Field id="gap-min" label="Gap between sends, from" hint="Minutes between one mailbox's emails, picked at random…">
            <Input id="gap-min" inputMode="numeric" value={String(v.minGapMinutes)} disabled={!manager} onChange={num("minGapMinutes")} />
          </Field>
          <Field id="gap-max" label="to" hint="…between these two, so it never sends in bursts.">
            <Input id="gap-max" inputMode="numeric" value={String(v.maxGapMinutes)} disabled={!manager} onChange={num("maxGapMinutes")} />
          </Field>
        </div>
        <p className="text-[12.5px] text-muted-foreground">Each campaign&apos;s own sending window (days and hours) is set on the campaign.</p>
      </Card>

      <Card
        title="Warming"
        live={initial.warmupLive}
        liveName="OWN_WARMUP_LIVE"
        aside={
          <label className="flex items-center gap-2.5 text-[13.5px]">
            <Switch checked={v.warmupEnabled} disabled={!manager} onCheckedChange={(on) => set("warmupEnabled", on)} />
            {v.warmupEnabled ? "On" : "Off"}
          </label>
        }
      >
        {!v.warmupEnabled && <p className="text-[13px] text-warning">Warming accounts in this workspace send and open nothing until you turn this back on.</p>}
        <div className="grid gap-5 md:grid-cols-[minmax(0,220px)_120px_120px_minmax(0,1fr)]">
          <Field id="zone" label="Timezone">
            <Select value={v.warmupTimezone} disabled={!manager} onValueChange={(z) => set("warmupTimezone", z)}>
              <SelectTrigger id="zone" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ZONES.map(([value, label]) => (
                  <SelectItem key={value} value={value}>
                    {label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </Field>
          <Field id="w-start" label="From">
            <Input id="w-start" type="time" value={v.warmupStart} disabled={!manager} onChange={(e) => set("warmupStart", e.target.value)} />
          </Field>
          <Field id="w-end" label="Until">
            <Input id="w-end" type="time" value={v.warmupEnd} disabled={!manager} onChange={(e) => set("warmupEnd", e.target.value)} />
          </Field>
          <fieldset className="space-y-1.5">
            <legend className="mb-1.5 text-sm font-medium">Days</legend>
            <div className="flex flex-wrap gap-1.5">
              {DAYS.map(([day, label]) => {
                const on = v.warmupDays.includes(day)
                return (
                  <button
                    key={day}
                    type="button"
                    aria-pressed={on}
                    disabled={!manager}
                    onClick={() => set("warmupDays", on ? v.warmupDays.filter((d) => d !== day) : [...v.warmupDays, day].sort())}
                    className={cn(
                      "h-8 w-11 rounded-md border text-[13px] transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ring",
                      on ? "border-primary bg-accent font-medium text-accent-foreground" : "text-muted-foreground hover:bg-muted",
                    )}
                  >
                    {label}
                  </button>
                )
              })}
            </div>
          </fieldset>
        </div>
        <fieldset className="space-y-4 rounded-lg border border-dashed p-4">
          <legend className="px-1 text-[14px] font-semibold">Warm-up limits</legend>
          <p className="-mt-1 text-[12.5px] text-muted-foreground">Apart from sending limits: warm-up emails never count against a mailbox&apos;s sending limit, and sending never uses these.</p>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-2">
              <Field id="w-target" label="Warm-up emails a day, per mailbox" hint="A warming mailbox works up to this. Each one can be changed on its own.">
                <Input id="w-target" inputMode="numeric" value={String(v.warmupDefaultTarget)} disabled={!manager} onChange={num("warmupDefaultTarget")} />
              </Field>
              {manager && (
                <label className="flex items-start gap-2 text-[13px]">
                  <Checkbox checked={applyAll} onCheckedChange={(on) => setApplyAll(on === true)} className="mt-0.5" />
                  <span>Also set every current warming mailbox to this</span>
                </label>
              )}
            </div>
            <Field id="w-cap" label="Workspace warm-up cap a day" hint="All warming mailboxes together. Empty: no cap.">
              <Input id="w-cap" inputMode="numeric" placeholder="No cap" value={warmCap} disabled={!manager} onChange={(e) => setWarmCap(e.target.value.replace(/\D/g, ""))} />
            </Field>
            <Field id="w-gap" label="Shortest gap between warm-up emails" hint="Minutes, for each mailbox.">
              <Input id="w-gap" inputMode="numeric" value={String(v.warmupMinGapMinutes)} disabled={!manager} onChange={num("warmupMinGapMinutes")} />
            </Field>
          </div>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            <Field id="w-start-per-day" label="Warm-up emails on day one" hint="A new warming mailbox starts here…">
              <Input id="w-start-per-day" inputMode="numeric" value={String(v.warmupStartPerDay)} disabled={!manager} onChange={num("warmupStartPerDay")} />
            </Field>
            <Field id="w-ramp" label="Added each day" hint="…and adds this many a day until it reaches its daily number.">
              <Input id="w-ramp" inputMode="numeric" value={String(v.warmupRampPerDay)} disabled={!manager} onChange={num("warmupRampPerDay")} />
            </Field>
          </div>
        </fieldset>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          <Field id="w-reply" label="Reply to (%) for new mailboxes" hint="The share of warm-up emails it answers.">
            <Input id="w-reply" inputMode="numeric" value={String(v.warmupDefaultReplyPercent)} disabled={!manager} onChange={num("warmupDefaultReplyPercent")} />
          </Field>
          <Field id="w-star" label="Star (%)" hint="The share it marks as important.">
            <Input id="w-star" inputMode="numeric" value={String(v.warmupStarPercent)} disabled={!manager} onChange={num("warmupStarPercent")} />
          </Field>
        </div>
      </Card>

      <Card title="LinkedIn and Instagram" status="Limits for each connected account. Each account on the Social accounts page can have its own.">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="li-invites" label="LinkedIn connection requests a day" hint="Per account. LinkedIn restricts accounts that send too many.">
            <Input id="li-invites" inputMode="numeric" value={String(v.linkedinDailyInvites)} disabled={!manager} onChange={num("linkedinDailyInvites")} />
          </Field>
          <Field id="li-week" label="LinkedIn connection requests a week" hint="Per account, whatever the daily number.">
            <Input id="li-week" inputMode="numeric" value={String(v.linkedinWeeklyInvites)} disabled={!manager} onChange={num("linkedinWeeklyInvites")} />
          </Field>
          <Field id="li-messages" label="LinkedIn messages a day" hint="Per account, to people already connected.">
            <Input id="li-messages" inputMode="numeric" value={String(v.linkedinDailyMessages)} disabled={!manager} onChange={num("linkedinDailyMessages")} />
          </Field>
          <Field id="ig-messages" label="Instagram messages a day" hint="Per account.">
            <Input id="ig-messages" inputMode="numeric" value={String(v.instagramDailyMessages)} disabled={!manager} onChange={num("instagramDailyMessages")} />
          </Field>
        </div>
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          <Field id="s-gap-min" label="Gap between actions, from" hint="Minutes between one account's requests and messages, picked at random…">
            <Input id="s-gap-min" inputMode="numeric" value={String(v.socialMinGapMinutes)} disabled={!manager} onChange={num("socialMinGapMinutes")} />
          </Field>
          <Field id="s-gap-max" label="to" hint="…between these two.">
            <Input id="s-gap-max" inputMode="numeric" value={String(v.socialMaxGapMinutes)} disabled={!manager} onChange={num("socialMaxGapMinutes")} />
          </Field>
        </div>
      </Card>

      {manager && (
        <div className="sticky bottom-0 -mx-1 flex flex-wrap items-center justify-end gap-3 rounded-xl border bg-card/95 px-4 py-3 backdrop-blur">
          {error ? (
            <p role="alert" className="mr-auto text-[13px] text-negative">
              {error}
            </p>
          ) : (
            dirty && <p className="mr-auto text-[13px] text-muted-foreground">Unsaved changes</p>
          )}
          <Button type="button" variant="ghost" disabled={!dirty || busy} onClick={() => (
              setV(initial),
              setCap(initial.workspaceDailyCap === null ? "" : String(initial.workspaceDailyCap)),
              setWarmCap(initial.warmupWorkspaceDailyCap === null ? "" : String(initial.warmupWorkspaceDailyCap)),
              setApplyAll(false),
              setError(null)
            )}>
            Discard
          </Button>
          <Button type="submit" disabled={!dirty || busy}>
            {busy ? "Saving…" : "Save settings"}
          </Button>
        </div>
      )}
    </form>
  )
}

function Card({ title, live, liveName, status, aside, children }: {
  title: string
  live?: boolean
  liveName?: string
  status?: string
  aside?: ReactNode
  children: ReactNode
}) {
  return (
    <section className="space-y-5 rounded-xl border bg-card p-5 md:p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-[16px] font-semibold">{title}</h2>
          <p className="text-[12.5px] text-muted-foreground">
            {status ?? (live ? "Live: emails go out for real." : `Dry run: nothing goes out until ${liveName} is turned on in Railway.`)}
          </p>
        </div>
        {aside}
      </div>
      {children}
    </section>
  )
}

function Field({ id, label, hint, children }: { id: string; label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      {children}
      {hint && <p className="text-[12.5px] leading-[18px] text-muted-foreground">{hint}</p>}
    </div>
  )
}
