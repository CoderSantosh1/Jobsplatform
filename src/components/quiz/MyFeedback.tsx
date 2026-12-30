"use client"
// Profile page list of the student's test feedback, with a badge where the team has replied since they last looked.
import { useEffect, useState } from "react"
import Link from "@/components/AppLink"
import { MessageSquare, Star } from "lucide-react"
import { attemptIdentity, readStoredUser } from "@/lib/auth-session"

type Item = {
  _id: string
  attemptId: string
  quizId: string
  quizTitle: string
  rating: number
  status: string
  lastMessage: string
  lastFrom: "user" | "admin"
  userUnread: number
  updatedAt: string | null
}

export default function MyFeedback() {
  const [items, setItems] = useState<Item[] | null>(null)

  useEffect(() => {
    let cancelled = false
    ;(async () => {
      try {
        const id = await attemptIdentity(readStoredUser()).catch(() => null)
        if (!id) return
        const qs = id.body.userId ? `?userId=${encodeURIComponent(id.body.userId)}` : ""
        const res = await fetch(`/api/feedback${qs}`, { headers: id.headers, cache: "no-store" })
        const json = await res.json().catch(() => null)
        if (!cancelled && res.ok && json?.success) setItems(json.data.items)
      } catch {
        // The profile works without this section.
      }
    })()
    return () => {
      cancelled = true
    }
  }, [])

  if (!items?.length) return null
  const unread = items.filter((i) => i.userUnread > 0).length

  return (
    <section className="rounded-2xl border border-amber-200 bg-white p-5 shadow-sm" aria-label="Your feedback">
      <div className="mb-4 flex items-center gap-2">
        <MessageSquare className="h-5 w-5 text-amber-800" aria-hidden="true" />
        <h2 className="text-xl font-bold text-gray-900">Your Feedback</h2>
        {unread > 0 && (
          <span className="rounded-full bg-green-600 px-2 py-0.5 text-xs font-bold text-white">
            {unread} new {unread === 1 ? "reply" : "replies"}
          </span>
        )}
      </div>
      <ul className="space-y-2">
        {items.map((i) => (
          <li key={i._id}>
            <Link
              href={`/quizzes/${i.quizId}/results?attemptId=${i.attemptId}#feedback`}
              className="flex items-start justify-between gap-3 rounded-xl border border-amber-100 p-3 transition hover:border-amber-300"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-gray-900">{i.quizTitle || "Test"}</span>
                  <span className="inline-flex items-center gap-0.5 text-xs text-amber-700">
                    <Star className="h-3.5 w-3.5 fill-amber-400 text-amber-400" aria-hidden="true" />
                    {i.rating}/5
                  </span>
                </div>
                <p className="mt-0.5 truncate text-sm text-gray-600">
                  {i.lastFrom === "admin" ? "Team: " : "You: "}
                  {i.lastMessage}
                </p>
              </div>
              {i.userUnread > 0 ? (
                <span className="shrink-0 rounded-full bg-green-600 px-2 py-0.5 text-xs font-bold text-white">New reply</span>
              ) : (
                <span className="shrink-0 text-xs text-gray-500">{i.lastFrom === "admin" ? "Replied" : "Sent"}</span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
