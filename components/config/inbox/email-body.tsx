"use client"

// A received email in the Master Inbox, shown the way a mail client shows it. The HTML goes into a sandboxed frame:
// no scripts, no forms, links open in a new tab. Without HTML (older messages, plain-text mail) the text is shown with
// "[label](link)" and bare links turned into short clickable links instead of long raw addresses.
import { Fragment, useEffect, useRef, useState } from "react"

const FRAME_HEAD =
  '<base target="_blank"><meta name="referrer" content="no-referrer">' +
  "<style>html,body{margin:0;padding:0;background:#fff;color:#111;font:14px/1.5 system-ui,sans-serif;overflow-wrap:anywhere}" +
  "img{max-width:100%;height:auto}table{max-width:100%}</style>"

export function EmailFrame({ html, title }: { html: string; title: string }) {
  const ref = useRef<HTMLIFrameElement>(null)
  const [height, setHeight] = useState(240)

  useEffect(() => {
    const frame = ref.current
    if (!frame) return
    let observer: ResizeObserver | undefined
    const fit = () => {
      const doc = frame.contentDocument
      if (!doc?.documentElement) return
      setHeight(Math.min(Math.max(doc.documentElement.scrollHeight, 80), 4000))
      observer?.disconnect()
      observer = new ResizeObserver(() => setHeight(Math.min(Math.max(doc.documentElement.scrollHeight, 80), 4000)))
      observer.observe(doc.documentElement)
    }
    frame.addEventListener("load", fit)
    return () => {
      frame.removeEventListener("load", fit)
      observer?.disconnect()
    }
  }, [html])

  return (
    <iframe
      ref={ref}
      title={title}
      // allow-same-origin only lets this page measure the frame's height; with no allow-scripts nothing in it can run.
      sandbox="allow-same-origin allow-popups allow-popups-to-escape-sandbox"
      srcDoc={`<!doctype html><html><head>${FRAME_HEAD}</head><body>${html}</body></html>`}
      className="w-full rounded-md border bg-white"
      style={{ height }}
    />
  )
}

const LINK = /\[([^\]\n]*)\]\((https?:\/\/[^\s)]+)\)|(https?:\/\/[^\s<>()]+)/g

function shortUrl(url: string): string {
  try {
    const u = new URL(url)
    return u.hostname.replace(/^www\./, "") + (u.pathname.length > 1 ? "/…" : "")
  } catch {
    return url.slice(0, 40)
  }
}

/** Plain text with markdown-style and bare links made clickable and short. */
export function EmailText({ text, className }: { text: string; className?: string }) {
  const parts: React.ReactNode[] = []
  let last = 0
  for (const m of text.matchAll(LINK)) {
    const start = m.index ?? 0
    parts.push(text.slice(last, start))
    const url = m[2] ?? m[3]
    const label = m[2] !== undefined ? m[1].trim() || shortUrl(url) : shortUrl(url)
    parts.push(
      <a key={start} href={url} target="_blank" rel="noopener noreferrer nofollow" className="text-primary underline underline-offset-2">
        {label}
      </a>,
    )
    last = start + m[0].length
  }
  parts.push(text.slice(last))
  return (
    <p className={className}>
      {parts.map((p, i) => (
        <Fragment key={i}>{p}</Fragment>
      ))}
    </p>
  )
}
