"use client"

import { useCallback, useEffect, useState } from "react"
import { api } from "./api"

// The sending dashboard's calls (/config): sender accounts and personas. Requests go through Coldbrew's own api(),
// so they carry the same session and reach the same backend.

export function errorText(e: unknown): string {
  return e instanceof Error ? e.message : "Something went wrong."
}

/** Load on mount and whenever `deps` change; `reload` loads again, keeping what's shown meanwhile. */
export function useApi<T>(load: () => Promise<T>, deps: unknown[]) {
  const [state, setState] = useState<{ data: T | null; error: string | null; loading: boolean }>({ data: null, error: null, loading: true })
  const [tick, setTick] = useState(0)
  useEffect(() => {
    let live = true
    load()
      .then((data) => live && setState({ data, error: null, loading: false }))
      .catch((e: unknown) => live && setState((s) => ({ data: s.data, error: errorText(e), loading: false })))
    return () => {
      live = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [...deps, tick])
  const reload = useCallback(() => {
    setState((s) => ({ ...s, loading: true }))
    setTick((t) => t + 1)
  }, [])
  return { ...state, reload, setData: (data: T) => setState({ data, error: null, loading: false }) }
}

// ---------- Who's signed in ----------

export type { Role } from "./types"

export interface Workspace {
  id: string
  name: string
}

export const fetchWorkspaces = () => api<Workspace[]>("/workspaces")
export const canManage = (role: string | undefined) => role === "admin" || role === "management"
// ---------- Sender accounts ----------

export type Security = "ssl" | "starttls"
export type SenderStatus = "untested" | "ok" | "failed" | "paused"

export interface Sender {
  id: string
  label: string
  fromName: string
  fromEmail: string
  provider: string
  personaId: string | null
  personaName: string | null
  smtpHost: string
  smtpPort: number
  smtpSecurity: Security
  smtpUsername: string
  smtpPasswordSet: boolean
  imapHost: string | null
  imapPort: number | null
  imapSecurity: Security | null
  imapUsername: string | null
  imapPasswordSet: boolean
  dailyLimit: number
  sentToday: number
  status: SenderStatus
  lastCheckedAt: string | null
  lastError: string | null
  createdAt: string
  pool: Pool
  warmupDailyTarget: number
  warmupReplyPercent: number
  warmupStartedAt: string | null
  warmupTargetToday: number
  warmupSentToday: number
  warmupReceived7d: number
  /** Received warm-up emails that landed in the inbox rather than spam, over 7 days. null until any were opened. */
  warmupInboxRate7d: number | null
  warmupRescued7d: number
  warmupReplied7d: number
  /** Labels a campaign can choose its mailboxes by. */
  tags: string[]
  /** Sending pool: today's count reached the daily limit (specs/006-mailbox-panel). */
  fullToday: boolean
  /** The warm-up verdict, for any mailbox that warms (warming, or sending with warmWhileSending); else null. */
  warmupStatus: WarmupStatus | null
  /** Sending pool: keeps warming while it sends (specs/007-warm-while-sending). Off by default. */
  warmWhileSending: boolean
}

/** sending: campaigns send from it. warming: the email warmer uses it. */
export type Pool = "sending" | "warming"

export interface SenderInput {
  label: string
  fromName: string
  fromEmail: string
  provider: string
  personaId: string | null
  smtpHost: string
  smtpPort: number
  smtpSecurity: Security
  smtpUsername: string
  smtpPassword: string | null
  imapHost: string | null
  imapPort: number | null
  imapSecurity: Security | null
  imapUsername: string | null
  imapPassword: string | null
  dailyLimit: number
  pool: Pool
  warmupDailyTarget: number
  warmupReplyPercent: number
  /** Adding: left out means off. Editing: left out keeps it. */
  warmWhileSending?: boolean
}

export interface TestResult {
  ok: boolean
  smtpError: string | null
  imapError: string | null
  imapChecked: boolean
  account: Sender
}

export const fetchSenders = (ws: string) => api<Sender[]>("/senders", { workspaceId: ws })
export const addSender = (ws: string, body: SenderInput) => api<Sender>("/senders", { workspaceId: ws, method: "POST", body })
export const editSender = (ws: string, id: string, body: SenderInput) => api<Sender>(`/senders/${id}`, { workspaceId: ws, method: "PUT", body })
export const pauseSender = (ws: string, id: string, paused: boolean) =>
  api<Sender>(`/senders/${id}/status`, { workspaceId: ws, method: "PATCH", body: { paused } })
export const moveSender = (ws: string, id: string, pool: Pool) =>
  api<Sender>(`/senders/${id}/pool`, { workspaceId: ws, method: "PATCH", body: { pool } })
export const testSender = (ws: string, id: string) => api<TestResult>(`/senders/${id}/test`, { workspaceId: ws, method: "POST" })
export const deleteSender = (ws: string, id: string) => api<void>(`/senders/${id}`, { workspaceId: ws, method: "DELETE" })

// ---------- Personas ----------

export interface Persona {
  id: string
  name: string
  title: string
  signature: string
  senders: number
  createdAt: string
}

export type PersonaInput = Pick<Persona, "name" | "title" | "signature">

export const fetchPersonas = (ws: string) => api<Persona[]>("/personas", { workspaceId: ws })
export const addPersona = (ws: string, body: PersonaInput) => api<Persona>("/personas", { workspaceId: ws, method: "POST", body })
export const editPersona = (ws: string, id: string, body: PersonaInput) =>
  api<Persona>(`/personas/${id}`, { workspaceId: ws, method: "PUT", body })
export const deletePersona = (ws: string, id: string) => api<void>(`/personas/${id}`, { workspaceId: ws, method: "DELETE" })

// ---------- Campaigns (Coldbrew's own sending) ----------

export type CampaignStatus = "draft" | "active" | "paused" | "archived"

export interface Schedule {
  timezone: string
  start: string
  end: string
  /** 1 is Monday, 7 is Sunday. */
  days: number[]
  /** Each weekday's own window ("1" … "7"); days not listed are off. When set it wins over start/end/days. */
  hours?: Record<string, { start: string; end: string }>
}

/** A campaign's rules (specs/002-sending-rules). */
export interface CampaignRules {
  stopOnReply: boolean
  stopOnBounce: boolean
  stopOnUnsubscribe: boolean
  /** Stop the rest of the company when a lead replies. */
  stopCompany: boolean
  sendPriority: "followups" | "new_first"
  dailyLimit: number | null
  /** Both null: the workspace's send delay. */
  minGapMinutes: number | null
  maxGapMinutes: number | null
  unsubscribeLink: "off" | "all" | "first"
  unsubscribeText: string
  includeRecipientName: boolean
}

/** Which mailboxes a campaign sends from; both empty: every connected sending mailbox. */
export interface CampaignMailboxes {
  tags: string[]
  senderIds: string[]
}

export interface CampaignCapacity {
  perMailboxPerDay: number
  mailboxes: number
  perDay: number
  windowHours: number
  dailyLimit: number | null
}

export type Channel = "email" | "linkedin" | "instagram"
/** email (email campaigns), invite (a LinkedIn connection request, first step only) or message (LinkedIn, Instagram). */
export type StepAction = "email" | "invite" | "message"

export type VariantLetter = "A" | "B" | "C" | "D" | "E"

/** One version of an email step (specs/004-sequence-variants US2). */
export interface Variant {
  id?: string
  letter: VariantLetter
  subject: string
  body: string
  /** Percent split: the percentage; equal split: 1. */
  weight: number
  paused: boolean
  /** Leads it was sent to (from the server). */
  sent?: number
}

export interface Step {
  id?: string
  stepOrder?: number
  delayDays: number
  action: StepAction
  threadMode: "new" | "reply"
  subject: string
  body: string
  /** Two to five variants, or none (a plain step). */
  split?: "equal" | "percent"
  variants?: Variant[]
}

export interface CampaignStats {
  leads: number
  active: number
  completed: number
  stopped: number
  sent: number
  dryRuns: number
  failed: number
  replies: number
  bounces: number
  unsubscribes: number
}

export interface Campaign {
  id: string
  name: string
  /** The ICP this campaign is for: every enabled ICP has one. null for one made by hand. */
  icpId: string | null
  icpName: string | null
  channel: Channel
  status: CampaignStatus
  schedule: Schedule
  steps: Step[]
  stats: CampaignStats
  rules: CampaignRules
  mailboxes: CampaignMailboxes
  /** Connected mailboxes it sends from now. */
  mailboxCount: number
  capacity: CampaignCapacity | null
  attentionCount: number
  /** All time, with the analytics definitions (specs/005-sending-analytics FR-011). */
  analytics: { sent: number; replied: number; bounced: number; enrolled: number; finished: number } | null
  /** Who made it; null for an ICP campaign. */
  createdBy: string | null
  createdAt: string
  updatedAt: string
}

export interface CampaignInput {
  name: string
  /** Set when it's made; it can't change. */
  channel: Channel
  schedule: Schedule
  steps: Step[]
  /** Omitted: a new campaign gets the defaults, an edit keeps what's stored. */
  rules?: CampaignRules
  mailboxes?: CampaignMailboxes
}

export type EnrollmentStatus = "active" | "paused" | "completed" | "stopped"

export interface Enrollment {
  id: string
  leadId: string
  name: string
  email: string | null
  /** LinkedIn and Instagram campaigns: their profile there. */
  profileUrl: string | null
  company: string
  /** The mailbox, or the LinkedIn or Instagram account, it sends from. */
  sender: string | null
  status: EnrollmentStatus
  stopReason: string | null
  nextStepOrder: number
  nextRunAt: string | null
  sent: number
  lastActivityAt: string | null
  createdAt: string
}

export interface Candidate {
  id: string
  name: string
  email: string
  company: string
  hasFirstEmail: boolean
  profileUrl: string | null
}

export type ActivityKind = "sent" | "dry_run" | "failed" | "skipped" | "reply" | "bounce" | "unsubscribe" | "auto_reply" | "deferred"

export interface Activity {
  id: string
  kind: ActivityKind
  at: string
  campaignId: string | null
  campaign: string | null
  leadId: string | null
  leadName: string
  leadEmail: string
  mailbox: string | null
  subject: string
  detail: string
  /** Which variant of the step it was (only when the step has more than one). */
  variant?: string | null
  /** The subsequence it came from, by name. */
  subsequence?: string | null
}

export interface SendingStatus {
  live: boolean
  warmupLive: boolean
  /** LinkedIn and Instagram (OWN_SOCIAL_LIVE): off, their steps are only logged. */
  socialLive: boolean
  variables: Record<string, string>
  socialVariables: Record<string, string>
  /** A new LinkedIn or Instagram campaign's steps. */
  socialSteps: Record<"linkedin" | "instagram", { action: StepAction; delayDays: number; body: string }[]>
}

export const fetchSendingStatus = () => api<SendingStatus>("/own-sending/status")
export const fetchCampaigns = (ws: string) => api<Campaign[]>("/campaigns", { workspaceId: ws })
export const fetchCampaign = (ws: string, id: string) => api<Campaign>(`/campaigns/${id}`, { workspaceId: ws })
export const addCampaign = (ws: string, body: CampaignInput) => api<Campaign>("/campaigns", { workspaceId: ws, method: "POST", body })
export const editCampaign = (ws: string, id: string, body: CampaignInput) =>
  api<Campaign>(`/campaigns/${id}`, { workspaceId: ws, method: "PUT", body })
export const setCampaignStatus = (ws: string, id: string, status: CampaignStatus) =>
  api<Campaign>(`/campaigns/${id}/status`, { workspaceId: ws, method: "PATCH", body: { status } })
export const deleteCampaign = (ws: string, id: string) => api<void>(`/campaigns/${id}`, { workspaceId: ws, method: "DELETE" })
export const fetchEnrollments = (ws: string, id: string, page = 1, pageSize = 2000) =>
  api<Enrollment[]>(`/campaigns/${id}/enrollments?limit=${pageSize}&offset=${(page - 1) * pageSize}`, { workspaceId: ws })
export const fetchCandidates = (ws: string, id: string, q: string, approvedOnly: boolean, icpOnly = true) =>
  api<Candidate[]>(`/campaigns/${id}/candidates?q=${encodeURIComponent(q)}&approvedOnly=${approvedOnly}&icpOnly=${icpOnly}`, { workspaceId: ws })
export const addLeads = (ws: string, id: string, leadIds: string[]) =>
  api<{ added: number; skipped: Record<string, number> }>(`/campaigns/${id}/enrollments`, { workspaceId: ws, method: "POST", body: { leadIds } })
export const actOnEnrollment = (ws: string, id: string, action: "pause" | "resume" | "stop") =>
  api<Enrollment>(`/enrollments/${id}`, { workspaceId: ws, method: "PATCH", body: { action } })
export const fetchActivity = (ws: string, opts: { campaignId?: string; kind?: "" | "sends" | "replies" | "problems"; range?: DayRange | null } = {}) =>
  api<Activity[]>(
    `/own-sending/activity?kind=${opts.kind ?? ""}${opts.campaignId ? `&campaignId=${opts.campaignId}` : ""}${opts.range ? `&from=${opts.range.from}&to=${opts.range.to}` : ""}`,
    { workspaceId: ws },
  )

export interface PreviewEmail {
  stepOrder: number
  delayDays: number
  /** Email steps: new or reply. LinkedIn and Instagram steps: invite or message. */
  threadMode: "new" | "reply" | "invite" | "message"
  subject: string
  body: string
  /** ready: exactly what goes out. to_write: a {{followUp}} Coldbrew hasn't written yet. problem: see note. */
  state: "ready" | "to_write" | "problem"
  note: string | null
}

export interface Preview {
  leadName: string
  leadEmail: string | null
  sender: string | null
  emails: PreviewEmail[]
}

/** Every email of the campaign as this lead gets it. write: Coldbrew writes missing follow-ups now (Claude). */
export const previewEnrollment = (ws: string, id: string, write = false) =>
  api<Preview>(`/enrollments/${id}/preview?write=${write}`, { workspaceId: ws, method: "POST" })

// ---------- Settings (sending limits and warm-up) ----------

export interface OwnSettings {
  sendingPaused: boolean
  defaultDailyLimit: number
  workspaceDailyCap: number | null
  minGapMinutes: number
  maxGapMinutes: number
  warmupEnabled: boolean
  warmupTimezone: string
  warmupStart: string
  warmupEnd: string
  warmupDays: number[]
  warmupStartPerDay: number
  warmupRampPerDay: number
  warmupDefaultTarget: number
  warmupDefaultReplyPercent: number
  warmupStarPercent: number
  /** Warm-up's own limits, apart from sending's. null: no cap. */
  warmupWorkspaceDailyCap: number | null
  warmupMinGapMinutes: number
  /** LinkedIn and Instagram, per account, unless the account has its own. */
  linkedinDailyInvites: number
  linkedinWeeklyInvites: number
  linkedinDailyMessages: number
  instagramDailyMessages: number
  socialMinGapMinutes: number
  socialMaxGapMinutes: number
}

/** Plus the server's switches: off, everything is a dry run, whatever the settings say. */
export interface OwnSettingsOut extends OwnSettings {
  sendingLive: boolean
  warmupLive: boolean
}

export const fetchOwnSettings = (ws: string) => api<OwnSettingsOut>("/own-sending/settings", { workspaceId: ws })
export const saveOwnSettings = (ws: string, body: OwnSettings) => api<OwnSettingsOut>("/own-sending/settings", { workspaceId: ws, method: "PUT", body })
/** Every warming mailbox in the workspace gets this many warm-up emails a day. */
export const warmupTargetToAll = (ws: string, warmupDailyTarget: number) =>
  api<{ updated: number }>("/own-sending/settings/warmup-target-to-all", { workspaceId: ws, method: "POST", body: { warmupDailyTarget } })

// ---------- Social accounts (LinkedIn and Instagram through Unipile) ----------

export type SocialProvider = "linkedin" | "instagram"
export type SocialStatus = "ok" | "connecting" | "credentials" | "permissions" | "error" | "stopped"

export interface SocialAccount {
  id: string
  provider: SocialProvider
  name: string
  username: string
  status: SocialStatus
  /** The mailbox it belongs to. */
  senderAccountId: string | null
  senderEmail: string | null
  /** Its own limits; null uses the workspace's for its network (Settings). */
  dailyInviteLimit: number | null
  dailyMessageLimit: number | null
  /** What applies to it. Instagram has no connection requests (0). */
  invitesPerDay: number
  invitesPerWeek: number
  messagesPerDay: number
  lastSyncedAt: string | null
  createdAt: string
}

export interface SocialList {
  /** UNIPILE_DSN and UNIPILE_API_KEY are set on the backend. */
  configured: boolean
  /** Unipile can report a new account straight away (PUBLIC_API_URL); otherwise Sync picks it up. */
  notified: boolean
  accounts: SocialAccount[]
}

export const fetchSocial = (ws: string) => api<SocialList>("/social-accounts", { workspaceId: ws })
export const connectSocial = (ws: string, provider: SocialProvider, returnUrl: string) =>
  api<{ url: string }>("/social-accounts/connect", { workspaceId: ws, method: "POST", body: { provider, returnUrl } })
export const reconnectSocial = (ws: string, id: string, returnUrl: string) =>
  api<{ url: string }>(`/social-accounts/${id}/reconnect?returnUrl=${encodeURIComponent(returnUrl)}`, { workspaceId: ws, method: "POST" })
export const syncSocial = (ws: string) => api<SocialList>("/social-accounts/sync", { workspaceId: ws, method: "POST" })
export const linkSocial = (ws: string, id: string, senderAccountId: string | null) =>
  api<SocialAccount>(`/social-accounts/${id}`, { workspaceId: ws, method: "PATCH", body: { senderAccountId } })
/** null puts a limit back to the workspace's. */
export const setSocialLimits = (ws: string, id: string, limits: { dailyInviteLimit?: number | null; dailyMessageLimit?: number | null }) =>
  api<SocialAccount>(`/social-accounts/${id}`, { workspaceId: ws, method: "PATCH", body: limits })
export const disconnectSocial = (ws: string, id: string) => api<void>(`/social-accounts/${id}`, { workspaceId: ws, method: "DELETE" })

// ---------- Lists: the bounce list and the blacklist (specs/002-sending-rules US2) ----------

export interface ListRef {
  id: string
  name: string
  email?: string | null
}

export interface BounceEntry {
  id: string
  keyType: "email" | "domain"
  keyValue: string
  /** send_refused: refused at send time; delivery_notice: a later failure notice; manual: added by hand. */
  source: "send_refused" | "delivery_notice" | "manual"
  detail: string
  campaign: ListRef | null
  lead: ListRef | null
  createdAt: string
}

/** An entry on Coldbrew's do-not-contact list, which is the sending dashboard's blacklist (one list for every workspace). */
export interface BlacklistEntry {
  id: string
  keyType: "domain" | "email" | "phone" | "place_id" | "name_location"
  keyValue: string
  reason: string
  businessName: string
  note: string
  source: "unsubscribe_link" | "reply_classification" | "manual" | "master_inbox" | null
  campaign: ListRef | null
  lead: ListRef | null
  createdAt: string
}

export const fetchBounces = (ws: string, q = "") =>
  api<{ items: BounceEntry[]; total: number }>(`/bounces${q ? `?q=${encodeURIComponent(q)}` : ""}`, { workspaceId: ws })
export const addBounce = (ws: string, keyType: "email" | "domain", keyValue: string) =>
  api<BounceEntry>("/bounces", { workspaceId: ws, method: "POST", body: { keyType, keyValue } })
export const removeBounce = (ws: string, id: string) => api<void>(`/bounces/${id}`, { workspaceId: ws, method: "DELETE" })

export const fetchBlacklist = (ws: string) => api<BlacklistEntry[]>("/exclusions", { workspaceId: ws })
export const addToBlacklist = (ws: string, keyType: "email" | "domain", value: string) =>
  api<BlacklistEntry>("/exclusions", { workspaceId: ws, method: "POST", body: { keyType, value, reason: "do_not_contact" } })
export const removeFromBlacklist = (ws: string, id: string) => api<void>(`/exclusions/${id}`, { workspaceId: ws, method: "DELETE" })

// ---------- Mailbox tags (specs/002-sending-rules US6) ----------

export const setSenderTags = (ws: string, id: string, tags: string[]) =>
  api<Sender>(`/senders/${id}/tags`, { workspaceId: ws, method: "PATCH", body: { tags } })
export const fetchSenderTags = (ws: string) => api<string[]>("/sender-tags", { workspaceId: ws })

// ---------- Needs attention (specs/002-sending-rules US7) ----------

export interface AttentionItem {
  kind: "mailbox_disconnected" | "failed_send" | "missing_variable" | "overdue" | "auto_paused"
  mailbox?: string
  reason?: string
  since?: string | null
  leads?: number
  lead?: ListRef
  step?: number
  variable?: string
  at?: string
  dueSince?: string
}

export const fetchAttention = (ws: string, campaignId: string) =>
  api<{ items: AttentionItem[]; count: number }>(`/campaigns/${campaignId}/attention`, { workspaceId: ws })

// ---------- Master Inbox (specs/003-master-inbox, contracts/api.md) ----------

export type Tag = "interested" | "not_interested" | "neutral" | "unsubscribe" | "out_of_office"
export type InboxView = "smart" | "nonwarmup" | "all"
export type InboundType = "reply" | "auto_reply" | "unsubscribe" | "bounce"

export interface ConversationRow {
  id: string
  lead: { id: string; name: string; email: string; company: string }
  campaign: { id: string; name: string }
  /** null: the mailbox the lead was emailed from has been removed. */
  mailbox: { id: string; email: string } | null
  tag: Tag | null
  tagSource: "auto" | "person" | null
  messageCount: number
  lastMessageAt: string
  subject: string
  snippet: string
  latestKind: "sent" | "received" | "answer"
  latestType: InboundType | null
  unread: boolean
  archived: boolean
  handled: boolean
}

export interface ConversationList {
  items: ConversationRow[]
  total: number
  counts: { smart: number; unread: number }
}

export interface InboxFilters {
  view: InboxView
  unread?: boolean
  archived?: boolean
  campaignId?: string
  mailboxId?: string
  tag?: Tag
  q?: string
  limit?: number
  offset?: number
}

export interface WarmupRow {
  id: string
  from: string
  to: string
  subject: string
  sentAt: string
  landedIn: string | null
}

export type MessageKind = "sent" | "received" | "answer" | "forward"

export interface InboxMessage {
  id: string
  kind: MessageKind
  type: InboundType | null
  step: number | null
  from: string
  to: string
  at: string
  subject: string
  body: string
  quoted: string
  fullTextKept: boolean
  truncated: boolean
  attachments: boolean
  sentBy: { id: string; name: string } | null
  note: string
  listed: boolean
  variant?: string | null
  subsequence?: string | null
  html?: string | null // a received email as it looks in a mail client; null for older ones
}

export interface ConversationDetail {
  conversation: ConversationRow
  header: { mailbox: string | null; campaign: string; leadStatus: string; mailboxGone: boolean }
  messages: InboxMessage[]
  lists: { doNotContact: boolean; bounced: boolean }
  can: { answer: boolean; answerReason: string | null; removeFromBlacklist: boolean }
  tagSetBy: string | null
}

export const TAG_LABEL: Record<Tag, string> = {
  interested: "Interested",
  not_interested: "Not interested",
  neutral: "Neutral",
  unsubscribe: "Unsubscribe",
  out_of_office: "Out of office",
}

function inboxQuery(f: InboxFilters): string {
  const p = new URLSearchParams({ view: f.view })
  if (f.unread) p.set("unread", "true")
  if (f.archived) p.set("archived", "true")
  if (f.campaignId) p.set("campaignId", f.campaignId)
  if (f.mailboxId) p.set("mailboxId", f.mailboxId)
  if (f.tag) p.set("tag", f.tag)
  if (f.q?.trim()) p.set("q", f.q.trim())
  if (f.limit) p.set("limit", String(f.limit))
  if (f.offset) p.set("offset", String(f.offset))
  return p.toString()
}

const inbox = (id: string, rest = "") => `/inbox/conversations/${id}${rest}`

export const fetchConversations = (ws: string, f: InboxFilters) =>
  api<ConversationList>(`/inbox/conversations?${inboxQuery(f)}`, { workspaceId: ws, fresh: true })
export const fetchWarmup = (ws: string) => api<WarmupRow[]>("/inbox/warmup", { workspaceId: ws, fresh: true })
export const fetchConversation = (ws: string, id: string) => api<ConversationDetail>(inbox(id), { workspaceId: ws, fresh: true })
export const setConversationRead = (ws: string, id: string, read: boolean) =>
  api<ConversationRow>(inbox(id, "/read"), { workspaceId: ws, method: "POST", body: { read } })
export const setConversationArchived = (ws: string, id: string, archived: boolean) =>
  api<ConversationRow>(inbox(id, "/archive"), { workspaceId: ws, method: "POST", body: { archived } })
export const setConversationTag = (ws: string, id: string, tag: Tag) =>
  api<ConversationRow>(inbox(id, "/tag"), { workspaceId: ws, method: "PUT", body: { tag } })
export const answerConversation = (ws: string, id: string, body: string) =>
  api<{ message: InboxMessage; conversation: ConversationRow }>(inbox(id, "/answer"), { workspaceId: ws, method: "POST", body: { body } })
export const forwardMessage = (ws: string, id: string, source: { kind: "received" | "sent" | "answer"; id: string }, to: string, note: string) =>
  api<{ message: InboxMessage }>(inbox(id, "/forward"), { workspaceId: ws, method: "POST", body: { source, to, note } })
export const unsubscribeLead = (ws: string, id: string) =>
  api<{ conversation: ConversationRow; stopped: number; added: boolean }>(inbox(id, "/unsubscribe"), { workspaceId: ws, method: "POST" })
export const removeLeadFromBlacklist = (ws: string, id: string) =>
  api<{ removed: number }>(inbox(id, "/blacklist"), { workspaceId: ws, method: "DELETE" })

// ---------- Spintax, variants and subsequences (specs/004-sequence-variants, contracts/api.md) ----------

export interface SpintaxCheck {
  valid: boolean
  error: string | null
  versions: number
  sample: string
}

export const checkSpintax = (text: string) => api<SpintaxCheck>("/campaigns/spintax", { method: "POST", body: { text } })

export const setVariantPaused = (ws: string, campaignId: string, stepOrder: number, letter: VariantLetter, paused: boolean) =>
  api<Variant[]>(`/campaigns/${campaignId}/steps/${stepOrder}/variants/${letter}`, { workspaceId: ws, method: "PATCH", body: { paused } })

export type SubsequenceTrigger = "tag" | "no_reply" | "phrase"
export type TriggerTag = "interested" | "not_interested" | "neutral" | "out_of_office"

export interface SubsequenceInput {
  name: string
  trigger: SubsequenceTrigger
  tag?: TriggerTag | null
  /** Tag trigger: a tag the AI set starts it too (default: only a person's). */
  aiTags?: boolean
  phrase?: string | null
  continueOnReply?: boolean
  steps: { delayDays: number; body: string }[]
}

export interface Subsequence extends SubsequenceInput {
  id: string
  status: "active" | "paused"
  position: number
  stats: { started: number; active: number; completed: number; stopped: number }
}

const subs = (campaignId: string, rest = "") => `/campaigns/${campaignId}/subsequences${rest}`

export const fetchSubsequences = (ws: string, campaignId: string) => api<Subsequence[]>(subs(campaignId), { workspaceId: ws, fresh: true })
export const addSubsequence = (ws: string, campaignId: string, body: SubsequenceInput) =>
  api<Subsequence>(subs(campaignId), { workspaceId: ws, method: "POST", body })
export const editSubsequence = (ws: string, campaignId: string, id: string, body: SubsequenceInput) =>
  api<Subsequence>(subs(campaignId, `/${id}`), { workspaceId: ws, method: "PUT", body })
export const setSubsequenceStatus = (ws: string, campaignId: string, id: string, status: "active" | "paused") =>
  api<Subsequence>(subs(campaignId, `/${id}/status`), { workspaceId: ws, method: "PATCH", body: { status } })
export const deleteSubsequence = (ws: string, campaignId: string, id: string) =>
  api<void>(subs(campaignId, `/${id}`), { workspaceId: ws, method: "DELETE" })

// ---------- Analytics (specs/005-sending-analytics, contracts/api.md) ----------
// Counts only: shares are worked out here, and show "–" when there's nothing to divide by (FR-005).

export interface AnalyticsTotals {
  contacted: number
  sent: number
  delivered: number
  bounced: number
  replied: number
  interested: number
  notInterested: number
  outOfOffice: number
  unsubscribed: number
  answeredFromInbox: number
}

export interface DayRow {
  day: string // YYYY-MM-DD, UTC
  sent: number
  replied: number
  interested: number
  bounced: number
  unsubscribed: number
}

export interface OverviewCampaignRow {
  id: string
  name: string
  status: string
  channel: string
  sent: number
  replied: number
  interested: number
  bounced: number
  enrolled: number
  finished: number
}

export type DashboardDays = 7 | 14 | 30

/** A range the person picked: UTC days, YYYY-MM-DD, both included. */
export type DayRange = { from: string; to: string }
const spanQuery = (r?: DayRange | null) => (r ? `&from=${r.from}&to=${r.to}` : "")

export interface Overview {
  range: { days: DashboardDays; from: string; to: string }
  totals: AnalyticsTotals
  daily: DayRow[]
  campaigns: OverviewCampaignRow[]
}

export type CampaignRange = "7d" | "30d" | "all" | "custom"

export interface StepResult {
  kind: "step" | "subsequence"
  order: number
  label: string
  sent: number
  delivered: number
  bounced: number
  replied: number
}

export interface VariantResult {
  letter: VariantLetter
  paused: boolean
  sent: number
  delivered: number
  replied: number
  interested: number
}

export interface SubsequenceResult {
  id: string
  name: string
  started: number
  active: number
  completed: number
  stopped: Record<string, number>
  sent: number
  repliedAfter: number
}

export interface MailboxResult {
  id: string
  email: string
  provider: string
  sent: number
  bounced: number
  replied: number
}

export interface CampaignAnalytics {
  campaign: { id: string; name: string; status: string; channel: string; timezone: string }
  range: { key: CampaignRange; from: string; to: string }
  totals: AnalyticsTotals & { enrolled: number; queued: number; finished: number }
  daily: DayRow[]
  replyBreakdown: { interested: number; notInterested: number; neutral: number; untagged: number; outOfOffice: number }
  hours: { hour: number; sent: number }[]
  steps: StepResult[]
  variants: { step: number; rows: VariantResult[] }[]
  subsequences: SubsequenceResult[]
  mailboxes: MailboxResult[]
}

export type AnalyticsTag = "interested" | "not_interested" | "neutral" | "out_of_office" | "unsubscribe"

export interface TagCount {
  tag: AnalyticsTag
  person: number
  ai: number
  total: number
}

export interface TagsView {
  range: { days: DashboardDays; from: string; to: string }
  overall: TagCount[]
  byCampaign: { campaignId: string; campaign: string; tags: TagCount[] }[]
}

export const fetchOverview = (ws: string, days: DashboardDays, custom?: DayRange | null) =>
  api<Overview>(`/analytics/overview?days=${days}${spanQuery(custom)}`, { workspaceId: ws, fresh: true })
export const fetchCampaignAnalytics = (ws: string, campaignId: string, range: CampaignRange, custom?: DayRange | null) =>
  api<CampaignAnalytics>(`/analytics/campaigns/${campaignId}?range=${range === "custom" ? "7d" : range}${spanQuery(custom)}`, { workspaceId: ws, fresh: true })
export const fetchTagsAnalytics = (ws: string, days: DashboardDays, custom?: DayRange | null) =>
  api<TagsView>(`/analytics/tags?days=${days}${spanQuery(custom)}`, { workspaceId: ws, fresh: true })

/** A share as a whole percent, or "–" when there's nothing to divide by. */
export function share(part: number, whole: number): string {
  return whole > 0 ? `${Math.round((part / whole) * 100)}%` : "–"
}

// ---------- Mailbox panel (specs/006-mailbox-panel contracts/api.md) ----------

export type WarmupStatus = "too_early" | "needs_review" | "ramping" | "ready"

export type MailboxCapacity =
  | { pool: "sending"; day: string; used: number; limit: number; left: number; full: boolean; warmup: { sent: number; target: number } | null }
  | { pool: "warming"; day: string; sent: number; target: number }

export interface MailboxPanel {
  mailbox: {
    id: string
    fromEmail: string
    fromName: string | null
    provider: string | null
    label: string | null
    pool: Pool
    status: SenderStatus
    tags: string[]
    lastCheckedAt: string | null
    lastError: string | null
  }
  capacity: MailboxCapacity
  activity: { today: number; yesterday: number; last7: number; last30: number; daily: { day: string; sent: number; bounced: number }[] }
  outcomes: {
    sent: number
    bounced: number
    contacted: number
    firstContacts: number
    replied: number
    interested: number
    outOfOffice: number
    unsubscribed: number
  }
  failures: {
    count30d: number
    recent: { at: string; campaignId: string | null; campaignName: string | null; leadName: string | null; leadEmail: string | null; error: string }[]
  }
  campaigns: { id: string; name: string; status: string; sent30d: number; waiting: number }[]
  warmup: null | {
    sentToday: number
    targetToday: number
    dailyTarget: number
    daysLeft: number
    received7d: number
    inbox7d: number
    spam7d: number
    rescued7d: number
    replied7d: number
    status: WarmupStatus
    failures30d: number
    lastFailure: { at: string; error: string } | null
    daily: { day: string; sent: number; received: number }[]
  }
}

export const fetchMailboxPanel = (ws: string, id: string) => api<MailboxPanel>(`/senders/${id}/panel`, { workspaceId: ws, fresh: true })

export interface SendingCapacity {
  day: string
  connected: number
  total: number
  sentToday: number
  limit: number
  left: number
  cap: number | null
  /** Sending mailboxes that keep warming: warm-up sent today, of their targets (0 when there are none). */
  warmupSentToday: number
  warmupTarget: number
}

export const fetchCapacity = (ws: string) => api<SendingCapacity>("/senders/capacity", { workspaceId: ws, fresh: true })

export const setWarmWhileSending = (ws: string, id: string, on: boolean) =>
  api<Sender>(`/senders/${id}/warm-while-sending`, { workspaceId: ws, method: "PATCH", body: { on } })

// ---------- Security and team (specs/008-security-team contracts/api.md) ----------

export interface SignInSession {
  id: string
  device: string
  ip: string | null
  startedAt: string
  lastUsedAt: string
  current: boolean
}
export const fetchSessions = (ws: string) => api<SignInSession[]>("/me/sessions", { workspaceId: ws, fresh: true })
export const endSession = (ws: string, id: string) => api<null>(`/me/sessions/${id}`, { workspaceId: ws, method: "DELETE" })
export const endOtherSessions = (ws: string) => api<{ signedOut: number }>("/me/sessions/sign-out-others", { workspaceId: ws, method: "POST" })

export interface TeamMember {
  id: string
  name: string
  email: string
  role: "admin" | "management" | "sales" | "prospector"
  status: "active" | "invited" | "deactivated"
  lastActiveAt: string | null
}
export const fetchTeam = (ws: string) => api<TeamMember[]>("/team", { workspaceId: ws, fresh: true })
export const addTeamMember = (ws: string, body: { name: string; email: string; role: string; password: string }) =>
  api<unknown>("/users", { workspaceId: ws, method: "POST", body: { ...body, workspaceIds: [ws] } })
export const changeTeamMember = (ws: string, id: string, body: { role?: string; status?: "active" | "deactivated" }) =>
  api<unknown>(`/users/${id}`, { workspaceId: ws, method: "PATCH", body: { ...body, workspaceIds: [ws] } })

export type WebhookEvent = "reply" | "interested" | "bounce" | "unsubscribe" | "out_of_office"
export interface Webhook {
  id: string
  url: string
  events: WebhookEvent[]
  status: "active" | "paused"
  createdAt: string
  createdBy: string | null
  lastDelivery: { status: string; code: number | null; at: string } | null
}
export interface WebhookDelivery {
  id: string
  event: string
  status: "pending" | "delivered" | "failed"
  attempts: number
  lastCode: number | null
  lastError: string | null
  createdAt: string
  deliveredAt: string | null
  nextTryAt: string | null
}
export const fetchWebhooks = (ws: string) => api<Webhook[]>("/webhooks", { workspaceId: ws, fresh: true })
export const addWebhook = (ws: string, url: string, events: WebhookEvent[]) =>
  api<Webhook & { secret: string }>("/webhooks", { workspaceId: ws, method: "POST", body: { url, events } })
export const editWebhook = (ws: string, id: string, body: { url?: string; events?: WebhookEvent[]; status?: "active" | "paused" }) =>
  api<Webhook>(`/webhooks/${id}`, { workspaceId: ws, method: "PATCH", body })
export const rotateWebhook = (ws: string, id: string) => api<Webhook & { secret: string }>(`/webhooks/${id}/rotate`, { workspaceId: ws, method: "POST" })
export const testWebhook = (ws: string, id: string) => api<{ deliveryId: string }>(`/webhooks/${id}/test`, { workspaceId: ws, method: "POST" })
export const deleteWebhook = (ws: string, id: string) => api<null>(`/webhooks/${id}`, { workspaceId: ws, method: "DELETE" })
export const fetchDeliveries = (ws: string, id: string) => api<WebhookDelivery[]>(`/webhooks/${id}/deliveries`, { workspaceId: ws, fresh: true })

export interface ApiKeyRow {
  id: string
  name: string
  prefix: string
  createdAt: string
  createdBy: string | null
  lastUsedAt: string | null
  revokedAt: string | null
}
export const fetchApiKeys = (ws: string) => api<ApiKeyRow[]>("/api-keys", { workspaceId: ws, fresh: true })
export const makeApiKey = (ws: string, name: string) => api<ApiKeyRow & { key: string }>("/api-keys", { workspaceId: ws, method: "POST", body: { name } })
export const revokeApiKey = (ws: string, id: string) => api<null>(`/api-keys/${id}`, { workspaceId: ws, method: "DELETE" })
