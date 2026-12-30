"use client"
// Feedback form shown under a test result. After the student sends it, the same box shows the chat with the
// admin: replies from the team appear here (and on the profile page), and the student can answer back.
import { useCallback, useEffect, useState } from "react"
import { MessageSquare, RefreshCw, Send, Star } from "lucide-react"
import { toast } from "sonner"
import { attemptIdentity, readStoredUser } from "@/lib/auth-session"
import { FEEDBACK_MAX_LENGTH, RATING_LABELS } from "@/lib/feedback-rules"

type Message = { _id: string; sender: "user" | "admin"; body: string; createdAt: string | null }
type Feedback = { _id: string; rating: number; status: string }
type Thread = { feedback: Feedback; messages: Message[] }

function when(value: string | null) {
  if (!value) return ""
  const d = new Date(value)
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("en-IN", { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" })
}

/** Headers and mobile number that identify the logged-in student, or null when they need to log in again. */
async function identity() {
  return attemptIdentity(readStoredUser()).catch(() => null)
}

/** The feedback and chat for this attempt (null if none yet), or loggedIn false when the student must log in. */
async function fetchThread(attemptId: string): Promise<{ loggedIn: boolean; thread: Thread | null }> {
  const id = await identity()
  if (!id) return { loggedIn: false, thread: null }
  const qs = new URLSearchParams({ attemptId })
  if (id.body.userId) qs.set("userId", id.body.userId)
  const res = await fetch(`/api/feedback?${qs}`, { headers: id.headers, cache: "no-store" })
  if (res.status === 401) return { loggedIn: false, thread: null }
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || "Could not load feedback")
  return { loggedIn: true, thread: json.data }
}

export default function TestFeedback({ attemptId }: { attemptId: string }) {
  const [thread, setThread] = useState<Thread | null>(null)
  const [loading, setLoading] = useState(true)
  const [loggedIn, setLoggedIn] = useState(true)
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)

  // Refresh button and after a clash: reads the chat again without hiding the box.
  const load = useCallback(async () => {
    try {
      const result = await fetchThread(attemptId)
      setLoggedIn(result.loggedIn)
      if (result.loggedIn) setThread(result.thread)
    } catch (e) {
      console.error(e)
    }
  }, [attemptId])

  useEffect(() => {
    let cancelled = false
    fetchThread(attemptId)
      .then((result) => {
        if (cancelled) return
        setLoggedIn(result.loggedIn)
        setThread(result.thread)
      })
      .catch((e) => console.error(e))
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => {
      cancelled = true
    }
  }, [attemptId])

  const send = async () => {
    const message = text.trim()
    if (!thread && !rating) {
      toast.error("Please choose a rating / Rating chuniye")
      return
    }
    if (!message) {
      toast.error("Please write your feedback / Apni baat likhiye")
      return
    }
    setSending(true)
    try {
      const id = await identity()
      if (!id) {
        setLoggedIn(false)
        return
      }
      const res = thread
        ? await fetch(`/api/feedback/${thread.feedback._id}`, {
            method: "POST",
            headers: { "Content-Type": "application/json", ...id.headers },
            body: JSON.stringify({ message, ...id.body }),
          })
        : await fetch("/api/feedback", {
            method: "POST",
            headers: { "Content-Type": "application/json", ...id.headers },
            body: JSON.stringify({ attemptId, rating, message, ...id.body }),
          })
      const json = await res.json().catch(() => null)
      if (!res.ok || !json?.success) {
        if (res.status === 409) await load()
        throw new Error(json?.error || "Could not send")
      }
      setThread(json.data)
      setText("")
      toast.success(thread ? "Message sent / Message bhej diya" : "Thank you for your feedback! / Feedback ke liye dhanyavaad!")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send")
    } finally {
      setSending(false)
    }
  }

  if (loading || !loggedIn) return null

  const shown = hover || rating

  return (
    <section id="feedback" aria-label="Test feedback" className="mb-8 scroll-mt-24 rounded-xl border-2 border-amber-200 bg-white p-5 shadow-lg sm:p-6">
      <div className="mb-4 flex items-start justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 to-orange-600 shadow">
            <MessageSquare className="h-5 w-5 text-white" aria-hidden="true" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-amber-900">{thread ? "Your feedback / Aapka feedback" : "How was this test? / Ye test kaisa laga?"}</h2>
            <p className="text-sm text-amber-700">
              {thread ? "Our team's replies appear here and on your profile." : "Tell us about questions, answers or anything we can improve."}
            </p>
          </div>
        </div>
        {thread && (
          <button
            type="button"
            onClick={() => load()}
            className="inline-flex items-center gap-1 rounded-lg border border-amber-200 px-2.5 py-1.5 text-xs font-medium text-amber-800 hover:bg-amber-50"
          >
            <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" /> Refresh
          </button>
        )}
      </div>

      {thread ? (
        <>
          <div className="mb-3 flex items-center gap-1 text-sm text-gray-600">
            <span>Your rating:</span>
            {[1, 2, 3, 4, 5].map((n) => (
              <Star key={n} className={`h-4 w-4 ${n <= thread.feedback.rating ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} aria-hidden="true" />
            ))}
            <span className="sr-only">{thread.feedback.rating} of 5</span>
          </div>
          <ol className="mb-4 max-h-96 space-y-3 overflow-y-auto rounded-lg bg-amber-50/60 p-3">
            {thread.messages.map((m) => (
              <li key={m._id} className={`flex ${m.sender === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm shadow-sm ${
                    m.sender === "user" ? "rounded-br-sm bg-amber-600 text-white" : "rounded-bl-sm border border-amber-200 bg-white text-gray-800"
                  }`}
                >
                  <p className={`mb-0.5 text-xs font-semibold ${m.sender === "user" ? "text-amber-100" : "text-amber-700"}`}>
                    {m.sender === "user" ? "You" : "SarkariResultsNow Team"}
                  </p>
                  <p className="whitespace-pre-wrap break-words">{m.body}</p>
                  <p className={`mt-1 text-right text-[11px] ${m.sender === "user" ? "text-amber-100" : "text-gray-500"}`}>{when(m.createdAt)}</p>
                </div>
              </li>
            ))}
          </ol>
          {thread.feedback.status === "closed" && (
            <p className="mb-2 text-xs text-gray-500">This conversation was marked resolved. You can still send a message.</p>
          )}
        </>
      ) : (
        <div className="mb-4">
          <div className="flex items-center gap-1" role="radiogroup" aria-label="Rating" onMouseLeave={() => setHover(0)}>
            {[1, 2, 3, 4, 5].map((n) => (
              <button
                key={n}
                type="button"
                role="radio"
                aria-checked={rating === n}
                aria-label={`${n} star${n > 1 ? "s" : ""}`}
                onClick={() => setRating(n)}
                onMouseEnter={() => setHover(n)}
                className="rounded p-0.5 focus:outline-none focus-visible:ring-2 focus-visible:ring-amber-400"
              >
                <Star className={`h-8 w-8 transition ${n <= shown ? "fill-amber-400 text-amber-400" : "text-gray-300"}`} aria-hidden="true" />
              </button>
            ))}
          </div>
          <p className="mt-1 h-5 text-sm font-medium text-amber-800">{shown ? RATING_LABELS[shown] : ""}</p>
        </div>
      )}

      <label htmlFor={`feedback-text-${attemptId}`} className="sr-only">
        {thread ? "Reply" : "Your feedback"}
      </label>
      <textarea
        id={`feedback-text-${attemptId}`}
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, FEEDBACK_MAX_LENGTH))}
        rows={thread ? 2 : 3}
        placeholder={thread ? "Write a reply / Jawab likhiye…" : "Write your feedback / Apna feedback likhiye…"}
        className="w-full rounded-lg border-2 border-amber-200 bg-white p-3 text-sm text-gray-900 outline-none focus:border-amber-400 focus:ring-2 focus:ring-amber-100"
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-xs text-gray-500">
          {text.length}/{FEEDBACK_MAX_LENGTH}
        </span>
        <button
          type="button"
          onClick={send}
          disabled={sending}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-600 to-orange-600 px-5 py-2 text-sm font-semibold text-white shadow hover:from-amber-700 hover:to-orange-700 disabled:opacity-60"
        >
          <Send className="h-4 w-4" aria-hidden="true" />
          {sending ? "Sending…" : thread ? "Send reply" : "Submit feedback"}
        </button>
      </div>
    </section>
  )
}
