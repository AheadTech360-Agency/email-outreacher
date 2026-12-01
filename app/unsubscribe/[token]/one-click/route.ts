// One-click unsubscribe (specs/002-sending-rules US3, RFC 8058). Mail apps POST here when a reader presses their own
// "Unsubscribe" button (List-Unsubscribe-Post: List-Unsubscribe=One-Click), and the page next to this route posts here
// too. No sign-in: the token in the address is the lead's signed link. This server forwards to the backend with the API
// secret, exactly as app/api/v1 does, so neither the backend's address nor the secret ever reaches anyone.
import { refusal } from "@/lib/authorized-urls"

const NO_STORE = { "Cache-Control": "no-store" }

export async function POST(request: Request, ctx: { params: Promise<{ token: string }> }) {
  // Only the host is checked: mail providers' servers send no Origin, and that's expected here.
  if (refusal(request, { api: false })) return new Response("Not authorized.", { status: 403, headers: NO_STORE })
  const backend = process.env.BACKEND_URL?.replace(/\/$/, "")
  const secret = process.env.API_SECRET
  if (!backend || !secret) return Response.json({ detail: "Unsubscribing isn't available right now. Try again later." }, { status: 503, headers: NO_STORE })

  const { token } = await ctx.params
  let res: Response
  try {
    res = await fetch(`${backend}/api/v1/unsubscribe/${encodeURIComponent(token)}`, {
      method: "POST",
      headers: { "X-Coldbrew-Secret": secret },
      cache: "no-store",
      redirect: "manual",
    })
  } catch {
    return Response.json({ detail: "Unsubscribing isn't available right now. Try again later." }, { status: 502, headers: NO_STORE })
  }
  if (res.ok) return Response.json({ ok: true }, { headers: NO_STORE })
  // Every kind of bad link gets the same answer, with nothing about any lead in it.
  return Response.json({ detail: "This link isn't valid." }, { status: 404, headers: NO_STORE })
}
