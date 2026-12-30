"use client"
// Feedback form shown at the end of a test result. The student rates the test and writes a message; after sending
// they only see a thank-you note. Replies from the team stay in the admin.
import { useEffect, useState } from "react"
import { CheckCircle2, MessageSquare, Send, Star } from "lucide-react"
import { toast } from "sonner"
import { attemptIdentity, readStoredUser } from "@/lib/auth-session"
import { FEEDBACK_MAX_LENGTH, RATING_LABELS } from "@/lib/feedback-rules"

/** Headers and mobile number that identify the logged-in student, or null when they need to log in again. */
async function identity() {
  return attemptIdentity(readStoredUser()).catch(() => null)
}

/** Whether this attempt already has feedback, or loggedIn false when the student must log in. */
async function fetchSubmitted(attemptId: string): Promise<{ loggedIn: boolean; submitted: boolean }> {
  const id = await identity()
  if (!id) return { loggedIn: false, submitted: false }
  const qs = new URLSearchParams({ attemptId })
  if (id.body.userId) qs.set("userId", id.body.userId)
  const res = await fetch(`/api/feedback?${qs}`, { headers: id.headers, cache: "no-store" })
  if (res.status === 401) return { loggedIn: false, submitted: false }
  const json = await res.json().catch(() => null)
  if (!res.ok || !json?.success) throw new Error(json?.error || "Could not load feedback")
  return { loggedIn: true, submitted: !!json.data?.submitted }
}

export default function TestFeedback({ attemptId }: { attemptId: string }) {
  const [submitted, setSubmitted] = useState(false)
  const [loading, setLoading] = useState(true)
  const [loggedIn, setLoggedIn] = useState(true)
  const [rating, setRating] = useState(0)
  const [hover, setHover] = useState(0)
  const [text, setText] = useState("")
  const [sending, setSending] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchSubmitted(attemptId)
      .then((result) => {
        if (cancelled) return
        setLoggedIn(result.loggedIn)
        setSubmitted(result.submitted)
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
    if (!rating) {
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
      const res = await fetch("/api/feedback", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...id.headers },
        body: JSON.stringify({ attemptId, rating, message, ...id.body }),
      })
      const json = await res.json().catch(() => null)
      if (res.status === 409) {
        setSubmitted(true)
        return
      }
      if (!res.ok || !json?.success) throw new Error(json?.error || "Could not send")
      setSubmitted(true)
      setText("")
    } catch (e) {
      toast.error(e instanceof Error ? e.message : "Could not send")
    } finally {
      setSending(false)
    }
  }

  if (loading || !loggedIn) return null

  if (submitted) {
    return (
      <section id="feedback" aria-label="Test feedback" className="mt-8 scroll-mt-24 rounded-xl border-2 border-green-200 bg-green-50 p-5 text-center shadow-lg sm:p-6">
        <CheckCircle2 className="mx-auto mb-2 h-10 w-10 text-green-600" aria-hidden="true" />
        <h2 className="text-lg font-bold text-green-800">Thank you for your feedback! / Feedback ke liye dhanyavaad!</h2>
        <p className="mt-1 text-sm text-green-700">Your feedback has been submitted. It helps us make our tests better.</p>
      </section>
    )
  }

  const shown = hover || rating

  return (
    <section id="feedback" aria-label="Test feedback" className="mt-8 scroll-mt-24 rounded-xl border-2 border-amber-200 bg-white p-5 shadow-lg sm:p-6">
      <div className="mb-4 flex items-center gap-3">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-amber-600 to-orange-600 shadow">
          <MessageSquare className="h-5 w-5 text-white" aria-hidden="true" />
        </div>
        <div>
          <h2 className="text-lg font-bold text-amber-900">How was this test? / Ye test kaisa laga?</h2>
          <p className="text-sm text-amber-700">Tell us about questions, answers or anything we can improve.</p>
        </div>
      </div>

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

      <label htmlFor={`feedback-text-${attemptId}`} className="sr-only">
        Your feedback
      </label>
      <textarea
        id={`feedback-text-${attemptId}`}
        value={text}
        onChange={(e) => setText(e.target.value.slice(0, FEEDBACK_MAX_LENGTH))}
        rows={3}
        placeholder="Write your feedback / Apna feedback likhiye…"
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
          {sending ? "Sending…" : "Submit feedback"}
        </button>
      </div>
    </section>
  )
}
