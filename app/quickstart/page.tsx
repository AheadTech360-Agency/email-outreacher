"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useState } from "react"
import { Rocket } from "lucide-react"
import { toast } from "sonner"
import { WorkspaceGate } from "@/components/companies/backend-state"
import { EmptyState } from "@/components/empty-state"
import { ManagerOnly } from "@/components/manager-only"
import { PageHeader } from "@/components/page-header"
import { RUN_STATUS } from "@/components/quickstart/run-status"
import { Say } from "@/components/say"
import { Pill } from "@/components/status"
import { TagInput } from "@/components/tag-input"
import { Button } from "@/components/ui/button"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Switch } from "@/components/ui/switch"
import { fetchQuickstartLimits, fetchQuickstartRuns, fetchSmartLists, endsWithAnalysis, runWhere, startQuickstart, useApi } from "@/lib/api"
import { useAuth } from "@/lib/auth"
import { ENRICH_COST } from "@/lib/costs"
import { formatUsd, shortDate } from "@/lib/format"
import { isProspector } from "@/lib/roles"
import { useStore } from "@/lib/store"
import { DEFAULT_PERMISSIONS, type ICP } from "@/lib/types"

const SEARCHES = ["google_maps", "linkedin", "web"] as const

// What each step costs, at the prices Coldbrew uses elsewhere (Google Maps, Apify on the Bronze plan, Claude Haiku).
const PRICE = {
  googleRequest: 0.035,
  // Filling in what's missing (lib/costs ENRICH_COST): a person's LinkedIn profile, a company's Instagram and LinkedIn page.
  profile: ENRICH_COST.linkedinProfile,
  instagramProfile: ENRICH_COST.instagram,
  linkedinPage: ENRICH_COST.linkedinCompany,
  verify: 0.004, // website (free) + Instagram profile + Claude's score
  verifySite: 0.001, // the website (free) + Claude's score only: no Apify
  linkedinCompany: 0.02, // the LinkedIn actor's start fee, once per company
  linkedinPerson: 0.003,
  linkedinPersonWithEmail: 0.012,
  post: 0.002,
  write: 0.003, // hook, email and score
  linkedinSearch: 0.004, // a company from LinkedIn's company search, with its details
  brief: 0.002, // a company's brief (Claude Haiku)
  googleSearch: 0.0045, // a page of Google results through Apify (less on paid Apify plans)
}

const hasOffer = (icp: ICP) => !!icp.productId || !!icp.offer.trim()
/** Whether research can verify anyone for it: Lead Intel's rule needs words to look for, or a condition (followers,
 * reviews, places, a website). Without either, every company it finds waits for someone to approve it by hand. */
const hasRule = (icp: ICP) =>
  icp.anyOf.length > 0 || icp.websiteAnyOf.length > 0 || icp.instagramAnyOf.length > 0 || icp.minFollowers !== null ||
  icp.maxFollowers !== null || icp.minReviews !== null || icp.requiresWebsite || icp.places.length > 0

export default function QuickstartPage() {
  return (
    <>
      <PageHeader
        title="Quick Start"
        description={
          <Say
            team="From a search, or the companies you imported, to ready-to-approve emails in one go. You approve every email before anything is sent."
            plain="Find companies, verify them, find their people, and get an analysis of each company and its people."
          />
        }
      />
      <div className="space-y-8 px-4 pb-10 md:px-8">
        <WorkspaceGate>{(wsId) => <QuickstartHome key={wsId} wsId={wsId} />}</WorkspaceGate>
      </div>
    </>
  )
}

function QuickstartHome({ wsId }: { wsId: string }) {
  const runs = useApi(() => fetchQuickstartRuns(wsId), [wsId])
  return (
    <>
      <NewRun wsId={wsId} />
      <section className="space-y-3">
        <h2 className="text-base font-semibold">Recent runs</h2>
        {runs.data && runs.data.length === 0 ? (
          <EmptyState icon={Rocket} title="No runs yet" description="Your first run shows up here, with its progress." />
        ) : (
          <div className="divide-y divide-rule rounded-lg border">
            {(runs.data ?? []).map((r) => (
              <Link key={r.id} href={`/quickstart/${r.id}`} className="flex flex-wrap items-center gap-3 px-4 py-3 hover:bg-muted/50">
                <span className="min-w-0 flex-1">
                  <span className="block font-medium">{r.icpName}</span>
                  <span className="block truncate text-xs text-muted-foreground">
                    {runWhere(r.settings)} · {shortDate(r.createdAt)}
                  </span>
                </span>
                <span className="text-xs text-muted-foreground tabular-nums">
                  {endsWithAnalysis(r.settings) ? `${r.steps.analysis?.done ?? 0} briefs` : `${r.steps.write?.done ?? 0} drafts`} · {formatUsd(r.spentUsd)} of {formatUsd(r.spendLimitUsd)}
                </span>
                <Pill tone={RUN_STATUS[r.status].tone}>{RUN_STATUS[r.status].label}</Pill>
              </Link>
            ))}
          </div>
        )}
      </section>
    </>
  )
}

function NewRun({ wsId }: { wsId: string }) {
  const { icps } = useStore()
  const { me } = useAuth()
  const router = useRouter()
  // A Prospector has only the searches an admin allows them, free web search, and the workspace's most per run.
  const prospector = isProspector(me?.role)
  const allowed = { ...DEFAULT_PERMISSIONS, ...me?.permissions }
  const searches = SEARCHES.filter((s) => allowed.search.includes(s))
  const noPosts = prospector && allowed.posts.length === 0
  const limits = useApi(() => (prospector ? fetchQuickstartLimits(wsId) : Promise.resolve(null)), [wsId, prospector])
  const cap = limits.data?.spendLimitUsd ?? null
  const ready = icps.filter((i) => i.enabled && hasOffer(i))
  const [picked, setSource] = useState<"google_maps" | "existing" | "linkedin" | "web">("google_maps")
  const source = prospector ? (searches.find((s) => s === picked) ?? searches[0] ?? "linkedin") : picked
  const existing = source === "existing"
  const linkedin = source === "linkedin"
  const web = source === "web"
  // Google Maps and the web option find more companies than are verified, so more can be verified when too few qualify.
  const pooled = source === "google_maps" || web
  // On: people come from LinkedIn (Apify). Off: only the email on each company's website, and nothing uses Apify.
  const [linkedinPeople, setLinkedinPeople] = useState(true)
  const siteOnly = web || (source === "google_maps" && !linkedinPeople)
  const lists = useApi(() => (prospector ? Promise.resolve(null) : fetchSmartLists(wsId, "company")), [wsId, prospector])
  const [listId, setListId] = useState("all")
  const [findPeople, setFindPeople] = useState(true)
  const [icpId, setIcpId] = useState("")
  const icp = icps.find((i) => i.id === icpId)
  const [terms, setTerms] = useState<string[]>([])
  const [places, setPlaces] = useState<string[]>([])
  const [titles, setTitles] = useState<string[]>([])
  const [n, setN] = useState({ radius: "10", requests: "20", companies: "10", minVerified: "", people: "2", leads: "20", posts: "5", limit: "" })
  const [findEmails, setFindEmails] = useState(true)
  const [onlyWithEmail, setOnlyWithEmail] = useState(true)
  // The LinkedIn option's web searches: Brave (free, 1,000 a month) unless Google through Apify is chosen.
  const [googleSearch, setGoogleSearch] = useState(false)
  const [starting, setStarting] = useState(false)

  const pick = (id: string) => {
    const chosen = icps.find((i) => i.id === id)
    setIcpId(id)
    setTerms(chosen?.searchTerms ?? [])
    setPlaces(chosen?.places ?? [])
    setTitles(chosen?.titles ?? [])
  }
  const num = (k: keyof typeof n) => Number(n[k])
  const field = (k: keyof typeof n) => (e: React.ChangeEvent<HTMLInputElement>) => setN((x) => ({ ...x, [k]: e.target.value }))

  // The most each step can cost: every company qualifies and every person becomes a lead.
  const people = num("companies") * num("people")
  const leads = Math.min(num("leads"), people)
  const peopleCost = num("companies") * PRICE.linkedinCompany + people * (findEmails ? PRICE.linkedinPersonWithEmail : PRICE.linkedinPerson)
  const lines = siteOnly
    ? [
        web
          ? { step: prospector ? "Find companies from web search results (free)" : "Find companies with web searches (Brave, free: up to 1,000 a month)", cost: 0 }
          : { step: prospector ? "Find companies" : "Find companies (Google Maps)", cost: num("requests") * PRICE.googleRequest },
        { step: `Verify ${num("companies")} companies from their websites`, cost: num("companies") * PRICE.verifySite },
        { step: "Contacts: the email each website lists", cost: 0 },
      ]
    : linkedin
    ? [
        { step: `Find ${num("companies")} companies${prospector ? "" : " on LinkedIn"}`, cost: num("companies") * PRICE.linkedinSearch },
        googleSearch
          ? { step: `Search Google for their websites, socials and people (up to ${num("companies") * 4} searches)`, cost: num("companies") * 4 * PRICE.googleSearch }
          : { step: prospector ? "Search the web for their websites, socials and people (free)"
              : `Search the web for their websites, socials and people (Brave, free: up to ${num("companies") * 4} of 1,000 a month)`, cost: 0 },
        { step: `Verify ${num("companies")} companies`, cost: num("companies") * PRICE.verify },
        { step: `Find up to ${people} people${findEmails ? " and their emails" : ""}`, cost: peopleCost },
        { step: prospector ? "Where no one is found yet: a further search for their people (at most)"
            : "Where LinkedIn finds no one: their profiles from a web search (at most)", cost: people * PRICE.profile },
      ]
    : existing
    ? [
        { step: `Take ${num("companies")} of your companies (already verified)`, cost: 0 },
        { step: "Read the websites not read yet (no AI)", cost: 0 },
        ...(findPeople
          ? [{ step: `Find people on LinkedIn where no one has a verified email yet (at most)`, cost: peopleCost }]
          : []),
        {
          step: `Fill in profiles for the ${leads} people written to and their companies, where not read yet`,
          cost: leads * (PRICE.profile + PRICE.instagramProfile + PRICE.linkedinPage),
        },
      ]
    : [
        { step: prospector ? "Find companies" : "Find companies (Google Maps)", cost: num("requests") * PRICE.googleRequest },
        { step: `Verify ${num("companies")} companies`, cost: num("companies") * PRICE.verify },
        { step: `Find up to ${people} people${findEmails ? " and their emails" : ""}`, cost: peopleCost },
      ]
  if (!noPosts && !siteOnly) lines.push({ step: `Read up to ${num("posts")} posts for ${leads} people`, cost: leads * num("posts") * PRICE.post })
  // The LinkedIn option, and any Prospector's run, ends with a brief per company; the others write the emails.
  const analysis = linkedin || prospector
  lines.push(analysis ? { step: `Analyse ${num("companies")} companies and their people: hooks to use`, cost: num("companies") * PRICE.brief }
    : { step: `Write ${leads} emails`, cost: leads * PRICE.write })
  // One lookup per place, and about 3 requests (one full set of 60) for each term in each place.
  const requestsNeeded = places.length + terms.length * places.length * 3
  const estimate = lines.reduce((sum, l) => sum + l.cost, 0)
  const suggested = Math.max(0.5, Math.ceil(estimate * 1.2 * 100) / 100)
  const limit = n.limit === "" ? (cap !== null ? Math.min(suggested, cap) : suggested) : Number(n.limit)

  const errors = [
    !icp && "Pick an ICP",
    !existing && !terms.length && "Add a search term",
    source === "google_maps" && !places.length && "Add a place",
    source === "google_maps" && !(num("radius") >= 1 && num("radius") <= 50) && "Radius: 1 to 50 miles (for a wider area, add a whole state or country)",
    pooled && !(num("requests") >= 2 && num("requests") <= 100) && `${prospector || web ? "Searches" : "Google requests"}: 2 to 100`,
    prospector && !searches.length && "Your account has no searches allowed. Ask an admin.",
    !(num("companies") >= 1 && num("companies") <= (linkedin ? 200 : 2000)) && `Companies: 1 to ${linkedin ? "200" : "2,000"}`,
    pooled && n.minVerified !== "" && !(Number.isInteger(num("minVerified")) && num("minVerified") >= 1) &&
      "Minimum verified companies: a whole number from 1",
    pooled && n.minVerified !== "" && num("minVerified") > num("companies") &&
      "Minimum verified companies can't be more than the companies to verify",
    !siteOnly && !(num("people") >= 1 && num("people") <= 10) && "People per company: 1 to 10",
    !(num("leads") >= 1 && num("leads") <= 2000) && "Most leads: 1 to 2,000",
    !siteOnly && !(num("posts") >= 0 && num("posts") <= 20) && "Posts per lead: 0 to 20",
    !(limit > 0 && limit <= 500) && "Spend limit: above $0, up to $500",
    cap !== null && limit > cap && `Spend limit: your runs can spend at most ${formatUsd(cap)}`,
    // The backend refuses the same: a run is checked against its limit between steps, so it must fit at its worst.
    cap !== null && estimate > cap && `These settings could cost up to ${formatUsd(estimate)}, over your ${formatUsd(cap)} a run: find fewer companies or people`,
    prospector && limits.data === undefined && !limits.error && "Loading your spend limit",
    // A Prospector can't approve companies by hand, so an ICP that verifies no one would end their run empty.
    prospector && icp && !hasRule(icp) && "Add words to recognise them to this ICP first (its Definition, \"Any of these words\")",
  ].filter(Boolean) as string[]

  const start = async () => {
    if (errors.length || !icp) return
    setStarting(true)
    try {
      const run = await startQuickstart(wsId, {
        icpId: icp.id, source, smartListId: existing && listId !== "all" ? listId : null, findPeople,
        searchTerms: existing ? [] : terms, places: existing ? [] : places, radiusMiles: num("radius"), googleRequests: num("requests"),
        companies: num("companies"), minVerified: pooled && n.minVerified !== "" ? num("minVerified") : null,
        linkedinPeople: source === "google_maps" ? linkedinPeople : true,
        peoplePerCompany: num("people"), titles, findEmails, leads: num("leads"),
        onlyWithEmail, postsPerLead: noPosts || siteOnly ? 0 : num("posts"), maxPostAgeDays: icp.maxPostAgeDays ?? 60, spendLimitUsd: limit,
        webSearch: googleSearch ? "google" : "brave",
      })  // prettier-ignore
      toast.success("Quick Start is running", { description: "You can leave this page: it carries on in the background." })
      router.push(`/quickstart/${run.id}`)
    } catch (e) {
      toast.error("Couldn't start it", { description: e instanceof Error ? e.message : undefined })
      setStarting(false)
    }
  }

  const number = (k: keyof typeof n, label: string, hint: string, warn = false) => (
    <div className="space-y-1.5">
      <Label htmlFor={`qs-${k}`}>{label}</Label>
      <Input id={`qs-${k}`} type="number" inputMode="numeric" className="w-28" value={n[k]} onChange={field(k)} />
      <p className={warn ? "text-xs text-amber-700 dark:text-amber-400" : "text-xs text-muted-foreground"}>{hint}</p>
    </div>
  )

  return (
    <section className="space-y-6 rounded-lg border p-5">
      <h2 className="text-base font-semibold">New run</h2>

      {!prospector && (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4" role="radiogroup" aria-label="Which companies">
        {([
          ["google_maps", "Find new companies", "Search Google Maps, verify what it finds, then find the people there."],
          ["existing", "Use companies I already have", "The ones you imported: already verified, and their people came with them."],
          ["linkedin", "Find on LinkedIn", "Search LinkedIn, find their websites and socials, verify, find the people, then get a brief on each with the hooks to use."],
          ["web", "Find on the web", "Web searches only. Keeps each company's own website, verifies from it, and uses the email it lists. No Apify, no LinkedIn, no posts."],
        ] as const).map(([key, title, hint]) => (
          <button
            key={key}
            type="button"
            role="radio"
            aria-checked={source === key}
            onClick={() => setSource(key)}
            className={`rounded-lg border p-3 text-left transition-colors ${source === key ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
          >
            <span className="block text-sm font-medium">{title}</span>
            <span className="block text-xs text-muted-foreground">{hint}</span>
          </button>
        ))}
      </div>
      )}
      {prospector && searches.length > 1 && (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label="Which search">
          {([
            ["google_maps", "Search local businesses", "Businesses around the places you pick: verify them, find their people, then get an analysis of each."],
            ["linkedin", "Search company profiles", "Companies that match the ICP, with their websites and socials: verify them, find their people, then get an analysis of each."],
            ["web", "Search the web", "Companies from web search results, read from their own websites only: the contact is the email each site lists, then an analysis of each."],
          ] as const).filter(([key]) => searches.some((s) => s === key)).map(([key, title, hint]) => (
            <button
              key={key}
              type="button"
              role="radio"
              aria-checked={source === key}
              onClick={() => setSource(key)}
              className={`rounded-lg border p-3 text-left transition-colors ${source === key ? "border-primary bg-primary/5" : "hover:bg-muted/50"}`}
            >
              <span className="block text-sm font-medium">{title}</span>
              <span className="block text-xs text-muted-foreground">{hint}</span>
            </button>
          ))}
        </div>
      )}
      {prospector && searches.length <= 1 && (
        <p className="text-sm text-muted-foreground">
          {source === "google_maps"
            ? "Find local businesses around the places you pick, verify them, find their people, then get an analysis of each company and its people."
            : web
              ? "Find companies from web search results, read from their own websites only: the contact is the email each site lists, then an analysis of each."
              : "Find companies, their websites and socials, verify them, find their people, then get an analysis of each company and its people, with the hooks to use."}
        </p>
      )}

      <div className="space-y-1.5">
        <Label>1. Who are you after?</Label>
        <Select value={icpId} onValueChange={pick}>
          <SelectTrigger className="w-full! sm:w-80!" aria-label="ICP">
            <SelectValue placeholder="Pick an ICP" />
          </SelectTrigger>
          <SelectContent>
            {icps.map((i) => (
              <SelectItem key={i.id} value={i.id} disabled={!ready.includes(i)}>
                {i.name}
                {!ready.includes(i) && " (add a product or offer first)"}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        {prospector ? (
          <p className="text-xs text-muted-foreground">Only ICPs with a product or offer can be picked. Ask Management to set one up.</p>
        ) : (
          <p className="text-xs text-muted-foreground">
            Only ICPs with a product or offer can be picked, so each email says what you sell. Set it on the ICP&apos;s{" "}
            <Link href="/icps" className="underline">
              Definition tab
            </Link>
            .
          </p>
        )}
      </div>

      {existing ? (
        <div className="space-y-1.5">
          <Label>2. Which of your companies</Label>
          <Select value={listId} onValueChange={setListId}>
            <SelectTrigger className="w-full! sm:w-80!" aria-label="Smart list">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All of this ICP&apos;s companies</SelectItem>
              {(lists.data?.lists ?? []).map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  Only the smart list {l.name} ({l.count.toLocaleString()})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <p className="text-xs text-muted-foreground">
            Only companies no one has written to yet, best score first. Each run picks up where the last one stopped.
          </p>
        </div>
      ) : (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="qs-terms">2. What to search {prospector ? "" : linkedin ? "LinkedIn " : web ? "the web " : "Google Maps "}for</Label>
          <TagInput id="qs-terms" value={terms} onChange={setTerms} placeholder="screen printing" />
          <p className="text-xs text-muted-foreground">
            {linkedin ? (prospector ? "Searched one after another until the limit." : "Searched on LinkedIn one after another until the limit.") : web ? "What you'd type into a search engine, like screen printing. Each is searched in each place." : prospector ? "What you'd type into a map search." : "What you'd type into Google Maps."} Press Enter after each.
          </p>
        </div>
        <div className="space-y-1.5">
          <Label htmlFor="qs-places">Where{linkedin || web ? " (optional)" : ""}</Label>
          <TagInput places id="qs-places" value={places} onChange={setPlaces} placeholder="Austin, TX" />
          <p className="text-xs text-muted-foreground">
            {web
              ? "Cities or countries anywhere, like Austin, TX or Karachi. Empty searches everywhere."
              : linkedin
              ? prospector ? "Cities, states or countries, like Austin or United States. Empty searches everywhere."
                : "Cities, states or countries as LinkedIn names them, like Austin or United States. Empty searches everywhere."
              : "Cities or postcodes anywhere, like Austin, TX or Karachi, or a whole state or country (searched in full)."}{" "}
            Press Enter after each.
          </p>
        </div>
      </div>
      )}

      {source === "google_maps" && (
        <div className="flex items-start justify-between gap-4 rounded-lg border p-3">
          <div className="space-y-0.5">
            <Label htmlFor="qs-linkedin-people" className="text-sm font-medium">
              {prospector ? "Look up each company's people" : "Find people on LinkedIn (Apify)"}
            </Label>
            <p className="text-xs text-muted-foreground">
              {linkedinPeople
                ? prospector
                  ? "On: people are looked up at each qualified company, then their posts can be read."
                  : "On: people come from LinkedIn, paid per profile, then their posts can be read."
                : prospector
                  ? "Off: the only contact is the email on the company's website. No extra lookups and no posts."
                  : "Off: the only contact is the email on the company's website. Nothing uses Apify: no LinkedIn, no Instagram, no posts."}
            </p>
          </div>
          <Switch id="qs-linkedin-people" checked={linkedinPeople} onCheckedChange={setLinkedinPeople} aria-label="Find people on LinkedIn" />
        </div>
      )}

      <div>
        <p className="mb-3 text-sm font-medium">3. How much of each step</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          {source === "google_maps" && number("radius", "Radius (miles)", "1 to 50, around each city. A state or country is searched in full.")}
          {source === "google_maps" &&
            number(
              "requests",
              prospector ? "Searches" : "Google requests",
              num("requests") < requestsNeeded
                ? `Too few for ${terms.length * places.length} searches: about ${requestsNeeded} lets each one run.`
                : "Each finds up to 20 businesses.",
              num("requests") < requestsNeeded,
            )}
          {web &&
            number(
              "requests",
              "Searches",
              prospector
                ? "Each finds up to 20 results; only a business's own website is kept."
                : "Each is one Brave search of up to 20 results, about half a business's own website. Free up to 1,000 a month, counted across all runs.",
            )}
          {existing
            ? number("companies", "Companies", "Up to 2,000 a run. The rest wait for the next one.")
            : linkedin
              ? number("companies", "Companies to find", "Up to 200 a run, new ones only.")
              : number("companies", "Companies to verify", "Of those found, up to 2,000. The rest wait on the Companies page.")}
          {pooled &&
            number(
              "minVerified",
              "Minimum verified companies",
              n.minVerified === ""
                ? "Optional. If fewer qualify, more of those found are verified until this many do."
                : `If fewer than ${num("minVerified")} qualify, more of those found are verified (about ${formatUsd(siteOnly ? PRICE.verifySite : PRICE.verify)} each, within the spend limit).`,
            )}
          {!siteOnly && number("people", "People per company", existing ? "Those with an email first." : prospector ? "Found at each company." : "Found on LinkedIn.")}
          {number("leads", analysis ? "Most people" : "Most emails", analysis ? (noPosts ? "People kept for the analysis." : "People whose posts are read.") : "People who get an email.")}
          {!noPosts && !siteOnly && number("posts", "Posts per person", analysis ? "0 skips reading posts." : "0 writes without posts.")}
        </div>
      </div>

      {siteOnly ? (
        <p className="text-xs text-muted-foreground">
          {prospector
            ? "The contact at each company is the email its website lists, so there are no job titles or lookups to set."
            : "The contact at each company is the email its website lists, so there are no job titles, LinkedIn lookups or posts to set."}
        </p>
      ) : (
      <div className="grid gap-4 md:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="qs-titles">Job titles to reach</Label>
          <TagInput id="qs-titles" value={titles} onChange={setTitles} placeholder="Owner, Founder" />
          <p className="text-xs text-muted-foreground">From the ICP. Empty: owners, founders, CEOs, presidents and general managers.</p>
        </div>
        <div className="space-y-3 pt-6">
          {existing && (
            <Label className="flex cursor-pointer items-start gap-2 font-normal">
              <Checkbox checked={findPeople} onCheckedChange={(v) => setFindPeople(v === true)} className="mt-0.5" />
              <span>Look on LinkedIn at companies where no one has an email yet</span>
            </Label>
          )}
          <Label className="flex cursor-pointer items-start gap-2 font-normal">
            <Checkbox checked={findEmails} onCheckedChange={(v) => setFindEmails(v === true)} className="mt-0.5" />
            <span>Find their work emails ($0.012 a person instead of $0.003)</span>
          </Label>
          <Label className="flex cursor-pointer items-start gap-2 font-normal">
            <Checkbox checked={onlyWithEmail} onCheckedChange={(v) => setOnlyWithEmail(v === true)} className="mt-0.5" />
            <span>Only make leads of people with an email (you can&apos;t send to the others)</span>
          </Label>
          {linkedin && !prospector && (
            <Label className="flex cursor-pointer items-start gap-2 font-normal">
              <Checkbox checked={googleSearch} onCheckedChange={(v) => setGoogleSearch(v === true)} className="mt-0.5" />
              <span>
                Search Google instead of Brave, through Apify (about $0.005 a search). Brave is free for 1,000 searches a month
                and finds less.
              </span>
            </Label>
          )}
        </div>
      </div>
      )}

      <div className="space-y-3">
        <p className="text-sm font-medium">4. What it can cost</p>
        <div className="divide-y divide-rule rounded-md border text-sm">
          {lines.map((l) => (
            <div key={l.step} className="flex justify-between px-3 py-1.5">
              <span>{l.step}</span>
              <span className="tabular-nums">{formatUsd(l.cost)}</span>
            </div>
          ))}
          <div className="flex justify-between px-3 py-1.5 font-medium">
            <span>{existing ? "At most" : "At most, if every company qualifies"}</span>
            <span className="tabular-nums">{formatUsd(estimate)}</span>
          </div>
        </div>
        <div className="flex flex-wrap items-end gap-4">
          <div className="space-y-1.5">
            <Label htmlFor="qs-limit">Spend limit (USD)</Label>
            <Input
              id="qs-limit"
              type="number"
              inputMode="decimal"
              className="w-28"
              placeholder={limit.toFixed(2)}
              value={n.limit}
              onChange={field("limit")}
            />
            <p className="text-xs text-muted-foreground">
              The run stops when it has spent this much.{cap !== null && ` Your runs can spend up to ${formatUsd(cap)}.`}
            </p>
          </div>
          <ManagerOnly runner>
            <Button disabled={!!errors.length || starting} onClick={() => void start()} className="mb-6">
              <Rocket /> {starting ? "Starting…" : "Start Quick Start"}
            </Button>
          </ManagerOnly>
        </div>
        {errors.length > 0 && icp && <p className="text-xs text-destructive">{errors.join(" · ")}</p>}
        {!prospector && icp && !hasRule(icp) && (
          <p className="text-xs text-muted-foreground">
            {icp.name} has no words to recognise them by, so every company found waits for you to approve it by hand.
          </p>
        )}
        <p className="text-xs text-muted-foreground">
          {analysis
            ? "Nothing is written or sent: the run ends with an analysis of each company and its people, and the hooks to use."
            : "Nothing is queued or sent: the run ends with drafts for you to approve, and queueing is still your call."}
        </p>
      </div>
    </section>
  )
}
