"use client";

import { useEffect, useRef, useState } from "react";
import { CheckCircle2, Inbox, MessageSquare, RefreshCw, Send, Star } from "lucide-react";
import Link from "@/components/AppLink";
import { adminFetch } from "@/lib/admin-fetch";
import { FEEDBACK_MAX_LENGTH } from "@/lib/feedback-rules";
import { Badge, Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard, type Tone } from "../_components/ui";
import { Btn, Pager, SearchBox, SelectBox, fmtDate, useAdminJson } from "../_components/kit";

type Feedback = {
  _id: string;
  attemptId: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userType: "account" | "mobile";
  userName: string;
  rating: number;
  status: "open" | "replied" | "closed";
  score: number | null;
  total: number | null;
  lastMessage: string;
  lastFrom: "user" | "admin";
  adminUnread: number;
  createdAt: string | null;
  updatedAt: string | null;
};
type Message = { _id: string; sender: "user" | "admin"; body: string; createdAt: string | null };
type ListData = {
  items: Feedback[];
  total: number;
  page: number;
  pages: number;
  counts: { all: number; unread: number; open: number; replied: number; closed: number };
  averageRating: number;
};
type Thread = { feedback: Feedback; messages: Message[] };

const STATUS_TONE: Record<Feedback["status"], Tone> = { open: "amber", replied: "emerald", closed: "slate" };

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" title={`${value} of 5`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} className={`h-3.5 w-3.5 ${n <= value ? "fill-amber-400 text-amber-400" : "text-neutral-600"}`} />
      ))}
    </span>
  );
}

export default function AdminFeedback() {
  const [filter, setFilter] = useState("");
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<string | null>(null);
  const [thread, setThread] = useState<Thread | null>(null);
  const [threadError, setThreadError] = useState("");
  const [reply, setReply] = useState("");
  const [saving, setSaving] = useState(false);
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const list = useAdminJson<ListData>(`/api/admin/feedback?filter=${filter}&q=${encodeURIComponent(search)}&page=${page}`);

  const openThread = async (id: string) => {
    setSelected(id);
    setThreadError("");
    try {
      const res = await adminFetch(`/api/admin/feedback/${id}`, { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || "Could not load the conversation.");
      setThread(json.data);
      if (list.data?.items.some((i) => i._id === id && i.adminUnread)) list.reload();
    } catch (e) {
      setThread(null);
      setThreadError(e instanceof Error ? e.message : "Could not load the conversation.");
    }
  };

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "nearest" });
  }, [thread?.messages.length]);

  const post = async (body: { message?: string; status?: string }) => {
    if (!selected) return;
    setSaving(true);
    setThreadError("");
    try {
      const res = await adminFetch(`/api/admin/feedback/${selected}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || "Could not save.");
      setThread(json.data);
      if (body.message) setReply("");
      list.reload();
    } catch (e) {
      setThreadError(e instanceof Error ? e.message : "Could not save.");
    } finally {
      setSaving(false);
    }
  };

  const counts = list.data?.counts;
  const f = thread?.feedback;

  return (
    <>
      <PageHeader
        eyebrow="Exam & Test Series"
        title="User Feedback"
        subtitle="Feedback students send after a test result. Replies stay here in the admin; students only see a thank-you note."
        actions={
          <Btn onClick={() => list.reload()} disabled={list.loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Btn>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="Waiting for reply"
          value={counts?.unread ?? "…"}
          icon={Inbox}
          tone="amber"
          onClick={() => {
            setFilter(filter === "unread" ? "" : "unread");
            setPage(0);
          }}
          active={filter === "unread"}
        />
        <StatCard label="All feedback" value={counts?.all ?? "…"} icon={MessageSquare} tone="indigo" onClick={() => { setFilter(""); setPage(0); }} active={filter === ""} />
        <StatCard label="Average rating" value={list.data ? (counts?.all ? `${list.data.averageRating} / 5` : "—") : "…"} icon={Star} tone="violet" />
        <StatCard
          label="Resolved"
          value={counts?.closed ?? "…"}
          icon={CheckCircle2}
          tone="emerald"
          onClick={() => {
            setFilter(filter === "closed" ? "" : "closed");
            setPage(0);
          }}
          active={filter === "closed"}
        />
      </div>

      <div className="grid gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]">
        <Card
          title="Inbox"
          actions={
            <SelectBox
              label="Show"
              value={filter}
              onChange={(v) => {
                setFilter(v);
                setPage(0);
              }}
              options={[
                { value: "", label: "All" },
                { value: "unread", label: "Waiting for reply" },
                { value: "open", label: "Open" },
                { value: "replied", label: "Replied" },
                { value: "closed", label: "Resolved" },
                ...[5, 4, 3, 2, 1].map((n) => ({ value: String(n), label: `${n} star${n > 1 ? "s" : ""}` })),
              ]}
            />
          }
        >
          <div className="mb-3 flex">
            <SearchBox value={q} onChange={setQ} placeholder="Search test, student or message" />
          </div>
          {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
          {list.loading && !list.data && <Skeleton className="h-64" />}
          {list.data && !list.data.items.length && <EmptyState message={filter || search ? "Nothing matches." : "No feedback yet."} />}
          <ul className="-mx-2 space-y-1">
            {list.data?.items.map((i) => (
              <li key={i._id}>
                <button
                  type="button"
                  onClick={() => openThread(i._id)}
                  className={`w-full rounded-lg px-3 py-2.5 text-left transition-colors ${selected === i._id ? "bg-neutral-800" : "hover:bg-neutral-900"}`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className={`truncate text-sm ${i.adminUnread ? "font-semibold text-white" : "text-neutral-200"}`}>{i.userName || i.userId}</span>
                    <span className="shrink-0 text-[11px] text-neutral-500">{fmtDate(i.updatedAt)}</span>
                  </div>
                  <div className="mt-0.5 flex items-center gap-2">
                    <Stars value={i.rating} />
                    <span className="truncate text-xs text-neutral-400">{i.quizTitle || "Deleted test"}</span>
                  </div>
                  <div className="mt-1 flex items-center justify-between gap-2">
                    <p className="truncate text-xs text-neutral-400">
                      {i.lastFrom === "admin" ? "You: " : ""}
                      {i.lastMessage}
                    </p>
                    {i.adminUnread > 0 ? <Badge tone="amber">{i.adminUnread} new</Badge> : <Badge tone={STATUS_TONE[i.status]}>{i.status === "closed" ? "resolved" : i.status}</Badge>}
                  </div>
                </button>
              </li>
            ))}
          </ul>
          {list.data && <Pager page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />}
        </Card>

        <Card title={f ? f.userName || f.userId : "Conversation"} subtitle={f ? `${f.userType === "mobile" ? `Mobile ${f.userId}` : "Google / email account"} · sent ${fmtDate(f.createdAt)}` : undefined}>
          {threadError && <ErrorState message={threadError} onRetry={selected ? () => openThread(selected) : undefined} />}
          {!f && !threadError && <EmptyState message="Pick a feedback on the left to read it and reply." />}
          {f && thread && (
            <>
              <div className="mb-4 flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border border-neutral-800 bg-neutral-950/40 px-4 py-3 text-sm">
                <Stars value={f.rating} />
                <Link href={`/quizzes/${f.quizId}`} className="truncate text-neutral-200 hover:text-white hover:underline" target="_blank">
                  {f.quizTitle || "Deleted test"}
                </Link>
                {f.score != null && f.total ? <span className="text-neutral-400">Score {f.score}/{f.total}</span> : null}
                <Badge tone={STATUS_TONE[f.status]}>{f.status === "closed" ? "resolved" : f.status}</Badge>
              </div>

              <ol className="mb-4 max-h-[28rem] space-y-3 overflow-y-auto pr-1">
                {thread.messages.map((m) => (
                  <li key={m._id} className={`flex ${m.sender === "admin" ? "justify-end" : "justify-start"}`}>
                    <div className={`max-w-[85%] rounded-2xl px-4 py-2.5 text-sm ${m.sender === "admin" ? "rounded-br-sm bg-indigo-600 text-white" : "rounded-bl-sm bg-neutral-800 text-neutral-100"}`}>
                      <p className="mb-0.5 text-xs font-semibold opacity-80">{m.sender === "admin" ? "You (admin)" : f.userName || "Student"}</p>
                      <p className="whitespace-pre-wrap break-words">{m.body}</p>
                      <p className="mt-1 text-right text-[11px] opacity-70">{fmtDate(m.createdAt)}</p>
                    </div>
                  </li>
                ))}
                <div ref={endRef} />
              </ol>

              <label htmlFor="admin-feedback-reply" className="sr-only">
                Reply
              </label>
              <textarea
                id="admin-feedback-reply"
                value={reply}
                onChange={(e) => setReply(e.target.value.slice(0, FEEDBACK_MAX_LENGTH))}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && (e.ctrlKey || e.metaKey) && reply.trim()) post({ message: reply });
                }}
                rows={3}
                placeholder="Write a reply to the student (Ctrl+Enter to send)"
                className="w-full rounded-lg border border-slate-200 bg-white p-3 text-sm text-slate-900 outline-none focus:border-indigo-400 focus:ring-2 focus:ring-indigo-100"
              />
              <div className="mt-2 flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs text-neutral-500">
                  {reply.length}/{FEEDBACK_MAX_LENGTH}
                </span>
                <div className="flex gap-2">
                  {f.status === "closed" ? (
                    <Btn onClick={() => post({ status: "open" })} disabled={saving}>
                      Reopen
                    </Btn>
                  ) : (
                    <Btn onClick={() => post({ status: "closed" })} disabled={saving}>
                      <CheckCircle2 className="h-4 w-4" /> Mark resolved
                    </Btn>
                  )}
                  <Btn tone="primary" onClick={() => post({ message: reply })} disabled={saving || !reply.trim()}>
                    <Send className="h-4 w-4" /> {saving ? "Sending…" : "Send reply"}
                  </Btn>
                </div>
              </div>
            </>
          )}
        </Card>
      </div>
    </>
  );
}
