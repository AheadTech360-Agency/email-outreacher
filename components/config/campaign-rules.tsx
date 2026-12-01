"use client"

// A campaign's rules on the sending dashboard (specs/002-sending-rules): what stops a lead, and (added story by story)
// the unsubscribe link, send priority, limits and hours, mailboxes and the recipient name.
import type { ReactNode } from "react"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import type { CampaignCapacity, CampaignRules, Schedule } from "@/lib/config-api"

/** A new campaign's rules: the same defaults the API gives one made without them. */
export const DEFAULT_RULES: CampaignRules = {
  stopOnReply: true,
  stopOnBounce: true,
  stopOnUnsubscribe: true,
  stopCompany: true,
  sendPriority: "followups",
  dailyLimit: null,
  minGapMinutes: null,
  maxGapMinutes: null,
  unsubscribeLink: "all",
  unsubscribeText: "Unsubscribe",
  includeRecipientName: false,
}

export function RulesSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="space-y-4 rounded-xl border bg-card p-5 md:p-6">
      <div>
        <h2 className="text-[15px] font-semibold">{title}</h2>
        {description && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{description}</p>}
      </div>
      {children}
    </section>
  )
}

function Toggle({ id, label, hint, checked, disabled, onChange }: {
  id: string
  label: string
  hint?: string
  checked: boolean
  disabled?: boolean
  onChange: (value: boolean) => void
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <div className="min-w-0">
        <Label htmlFor={id} className="text-[13.5px]">
          {label}
        </Label>
        {hint && <p className="mt-0.5 text-[12.5px] text-muted-foreground">{hint}</p>}
      </div>
      <Switch id={id} checked={checked} disabled={disabled} onCheckedChange={onChange} />
    </div>
  )
}

/** Stop rules and company replies (US1). */
export function StopRules({ rules, disabled, onChange }: { rules: CampaignRules; disabled?: boolean; onChange: (patch: Partial<CampaignRules>) => void }) {
  return (
    <RulesSection title="Stop rules" description="What ends a lead's campaign. A bounced or unsubscribed address is never emailed again by any campaign, whatever these say.">
      <div className="space-y-3.5">
        <Toggle id="stop-on-reply" label="Stop on reply" hint="Out-of-office replies never stop anyone." checked={rules.stopOnReply} disabled={disabled}
          onChange={(v) => onChange({ stopOnReply: v })} />
        <Toggle id="stop-on-bounce" label="Stop on bounce" checked={rules.stopOnBounce} disabled={disabled} onChange={(v) => onChange({ stopOnBounce: v })} />
        <Toggle id="stop-on-unsubscribe" label="Stop on unsubscribe" checked={rules.stopOnUnsubscribe} disabled={disabled}
          onChange={(v) => onChange({ stopOnUnsubscribe: v })} />
        <Toggle id="stop-company" label="Stop the rest of the company when a lead replies"
          hint="Other leads at the same company domain stop too. Free email addresses (Gmail, Outlook…) are never a company."
          checked={rules.stopCompany} disabled={disabled} onChange={(v) => onChange({ stopCompany: v })} />
      </div>
    </RulesSection>
  )
}

/** The one-click unsubscribe link (US3). */
export function UnsubscribeLink({ rules, disabled, onChange }: { rules: CampaignRules; disabled?: boolean; onChange: (patch: Partial<CampaignRules>) => void }) {
  const on = rules.unsubscribeLink !== "off"
  return (
    <RulesSection title="Unsubscribe link" description="A link at the end of the email, and the one-click Unsubscribe button mail apps show. Applies to emails not yet sent.">
      <Toggle id="unsubscribe-link" label="Include an unsubscribe link" checked={on} disabled={disabled}
        onChange={(v) => onChange({ unsubscribeLink: v ? "all" : "off" })} />
      {on && (
        <div className="grid gap-4 md:grid-cols-[minmax(0,220px)_minmax(0,1fr)]">
          <div className="space-y-1.5">
            <Label htmlFor="unsubscribe-which">Which emails</Label>
            <Select value={rules.unsubscribeLink} disabled={disabled} onValueChange={(v) => onChange({ unsubscribeLink: v as CampaignRules["unsubscribeLink"] })}>
              <SelectTrigger id="unsubscribe-which" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Every email</SelectItem>
                <SelectItem value="first">The first email only</SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="unsubscribe-text">Link text</Label>
            <Input id="unsubscribe-text" value={rules.unsubscribeText} maxLength={60} disabled={disabled} onChange={(e) => onChange({ unsubscribeText: e.target.value })} />
          </div>
        </div>
      )}
    </RulesSection>
  )
}

/** Send priority (US4). */
export function SendPriority({ rules, disabled, onChange }: { rules: CampaignRules; disabled?: boolean; onChange: (patch: Partial<CampaignRules>) => void }) {
  return (
    <RulesSection title="Send priority" description="Only matters when more emails are due than the limits allow today.">
      <div className="max-w-sm space-y-1.5">
        <Label htmlFor="send-priority">What goes first</Label>
        <Select value={rules.sendPriority} disabled={disabled} onValueChange={(v) => onChange({ sendPriority: v as CampaignRules["sendPriority"] })}>
          <SelectTrigger id="send-priority" className="w-full">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="followups">Prioritize follow-ups</SelectItem>
            <SelectItem value="new_first">New leads first</SelectItem>
          </SelectContent>
        </Select>
        <p className="text-[12.5px] text-muted-foreground">
          {rules.sendPriority === "followups"
            ? "Follow-ups are sent first; what's left of the day's limit goes to new leads."
            : "First emails to new leads are sent first; follow-ups get what's left."}
        </p>
      </div>
    </RulesSection>
  )
}

export const ZONES = [
  ["America/New_York", "Eastern (New York)"],
  ["America/Chicago", "Central (Chicago)"],
  ["America/Denver", "Mountain (Denver)"],
  ["America/Phoenix", "Arizona (Phoenix)"],
  ["America/Los_Angeles", "Pacific (Los Angeles)"],
  ["America/Anchorage", "Alaska"],
  ["Pacific/Honolulu", "Hawaii"],
  ["Europe/London", "London"],
  ["Asia/Karachi", "Pakistan (Karachi)"],
  ["UTC", "UTC"],
] as const

const WEEKDAYS = [
  ["1", "Monday"],
  ["2", "Tuesday"],
  ["3", "Wednesday"],
  ["4", "Thursday"],
  ["5", "Friday"],
  ["6", "Saturday"],
  ["7", "Sunday"],
] as const

/** A schedule's per-weekday hours, from either shape (an old start/end/days one is the same window on each of its days). */
export function hoursOf(schedule: Schedule): Record<string, { start: string; end: string }> {
  if (schedule.hours) return schedule.hours
  return Object.fromEntries(schedule.days.map((d) => [String(d), { start: schedule.start, end: schedule.end }]))
}

/** The schedule to save: per-weekday hours, plus the old fields derived from them (what older readers use). */
export function withHours(schedule: Schedule, hours: Record<string, { start: string; end: string }>): Schedule {
  const days = Object.keys(hours).map(Number).sort()
  const windows = Object.values(hours)
  return {
    timezone: schedule.timezone,
    hours,
    days,
    start: windows.length ? windows.map((w) => w.start).sort()[0] : schedule.start,
    end: windows.length ? windows.map((w) => w.end).sort().slice(-1)[0] : schedule.end,
  }
}

/** Sending days and hours, each weekday its own (US5). */
export function ScheduleHours({ schedule, disabled, onChange }: { schedule: Schedule; disabled?: boolean; onChange: (next: Schedule) => void }) {
  const hours = hoursOf(schedule)
  const setDay = (day: string, value: { start: string; end: string } | null) => {
    const next = { ...hours }
    if (value) next[day] = value
    else delete next[day]
    onChange(withHours(schedule, next))
  }
  return (
    <RulesSection title="Schedule" description="Emails go out at random times inside each day's hours, in this timezone.">
      <div className="max-w-xs space-y-1.5">
        <Label htmlFor="campaign-zone">Timezone</Label>
        <Select value={schedule.timezone} disabled={disabled} onValueChange={(timezone) => onChange({ ...withHours(schedule, hours), timezone })}>
          <SelectTrigger id="campaign-zone" className="w-full">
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
      </div>
      <div className="divide-y divide-rule rounded-lg border">
        {WEEKDAYS.map(([day, label]) => {
          const window = hours[day]
          return (
            <div key={day} className="flex flex-wrap items-center gap-3 px-3 py-2.5">
              <Switch id={`day-${day}`} checked={!!window} disabled={disabled} aria-label={`Send on ${label}`}
                onCheckedChange={(on) => setDay(day, on ? { start: "09:00", end: "17:00" } : null)} />
              <Label htmlFor={`day-${day}`} className="w-24 text-[13.5px]">
                {label}
              </Label>
              {window ? (
                <>
                  <Input type="time" aria-label={`${label} from`} className="w-32" value={window.start} disabled={disabled}
                    onChange={(e) => setDay(day, { ...window, start: e.target.value })} />
                  <span className="text-[13px] text-muted-foreground">to</span>
                  <Input type="time" aria-label={`${label} until`} className="w-32" value={window.end} disabled={disabled}
                    onChange={(e) => setDay(day, { ...window, end: e.target.value })} />
                </>
              ) : (
                <span className="text-[13px] text-muted-foreground">Off</span>
              )}
            </div>
          )
        })}
      </div>
    </RulesSection>
  )
}

const num = (value: string): number | null => (value.trim() === "" ? null : Math.max(0, Math.floor(Number(value))))

/** The campaign's own daily limit and send delay, with the capacity they allow (US5). */
export function Limits({ rules, capacity, disabled, onChange }: {
  rules: CampaignRules
  capacity?: CampaignCapacity | null
  disabled?: boolean
  onChange: (patch: Partial<CampaignRules>) => void
}) {
  return (
    <RulesSection title="Limits" description="On top of each mailbox's own daily limit. Leave the delay empty to use the workspace's.">
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="space-y-1.5">
          <Label htmlFor="daily-limit">Daily campaign limit</Label>
          <Input id="daily-limit" type="number" min={1} max={10000} placeholder="No limit" value={rules.dailyLimit ?? ""} disabled={disabled}
            onChange={(e) => onChange({ dailyLimit: num(e.target.value) })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="min-gap">Send delay, shortest (minutes)</Label>
          <Input id="min-gap" type="number" min={1} max={240} placeholder="Workspace's" value={rules.minGapMinutes ?? ""} disabled={disabled}
            onChange={(e) => onChange({ minGapMinutes: num(e.target.value) })} />
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="max-gap">Send delay, longest (minutes)</Label>
          <Input id="max-gap" type="number" min={1} max={240} placeholder="Workspace's" value={rules.maxGapMinutes ?? ""} disabled={disabled}
            onChange={(e) => onChange({ maxGapMinutes: num(e.target.value) })} />
        </div>
      </div>
      <p className="text-[12.5px] text-muted-foreground">Randomizes the wait between two sends from the same mailbox.</p>
      {capacity && (
        <p className="text-[13px]" data-testid="capacity">
          Your send delay allows about {capacity.perMailboxPerDay} per inbox per day over a {capacity.windowHours}h window ({capacity.mailboxes}{" "}
          {capacity.mailboxes === 1 ? "inbox" : "inboxes"}), {capacity.perDay} a day in all
          {capacity.dailyLimit ? `, within the campaign's limit of ${capacity.dailyLimit}` : ""}. Each inbox&apos;s own daily limit applies on top.
        </p>
      )}
    </RulesSection>
  )
}

/** Every rules section the editor shows for an email campaign, in order. */
export function CampaignRulesForm({ rules, schedule, capacity, disabled, onChange, onSchedule }: {
  rules: CampaignRules
  schedule: Schedule
  capacity?: CampaignCapacity | null
  disabled?: boolean
  onChange: (patch: Partial<CampaignRules>) => void
  onSchedule: (next: Schedule) => void
}) {
  return (
    <div className="space-y-6">
      <ScheduleHours schedule={schedule} disabled={disabled} onChange={onSchedule} />
      <Limits rules={rules} capacity={capacity} disabled={disabled} onChange={onChange} />
      <SendPriority rules={rules} disabled={disabled} onChange={onChange} />
      <StopRules rules={rules} disabled={disabled} onChange={onChange} />
      <UnsubscribeLink rules={rules} disabled={disabled} onChange={onChange} />
      <RulesSection title="Recipient">
        <Toggle id="recipient-name" label="Include recipient name" hint={`The To field reads "Mia Lopez <mia@…>" instead of the bare address, when the lead's name is known.`}
          checked={rules.includeRecipientName} disabled={disabled} onChange={(v) => onChange({ includeRecipientName: v })} />
      </RulesSection>
    </div>
  )
}
