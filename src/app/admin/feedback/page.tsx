"use client";

import { useEffect, useState } from "react";
import { MessageSquare, RefreshCw, Star } from "lucide-react";
import Link from "@/components/AppLink";
import { Card, EmptyState, ErrorState, PageHeader, Skeleton, StatCard } from "../_components/ui";
import { Btn, Pager, SearchBox, fmtDate, useAdminJson } from "../_components/kit";

type Feedback = {
  _id: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userType: "account" | "mobile";
  userName: string;
  rating: number;
  score: number | null;
  total: number | null;
  message: string;
  createdAt: string | null;
};
type ListData = { items: Feedback[]; total: number; all: number; page: number; pages: number };

/** Stars for older feedback sent while the form still asked for a rating; new feedback has none (rating 0). */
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
  const [q, setQ] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(q);
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [q]);

  const list = useAdminJson<ListData>(`/api/admin/feedback?q=${encodeURIComponent(search)}&page=${page}`);

  return (
    <>
      <PageHeader
        eyebrow="Exam & Test Series"
        title="User Feedback"
        subtitle="Feedback students send at the end of a test result, exactly as they wrote it. Newest first."
        actions={
          <Btn onClick={() => list.reload()} disabled={list.loading}>
            <RefreshCw className="h-4 w-4" /> Refresh
          </Btn>
        }
      />

      <div className="mb-6 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard label="All feedback" value={list.data?.all ?? "…"} icon={MessageSquare} tone="indigo" />
      </div>

      <Card title="Feedback">
        <div className="mb-4 flex">
          <SearchBox value={q} onChange={setQ} placeholder="Search test, student or message" />
        </div>
        {list.error && <ErrorState message={list.error} onRetry={list.reload} />}
        {list.loading && !list.data && <Skeleton className="h-64" />}
        {list.data && !list.data.items.length && <EmptyState message={search ? "Nothing matches." : "No feedback yet."} />}
        <ul className="space-y-3">
          {list.data?.items.map((i) => (
            <li key={i._id} className="rounded-lg border border-neutral-800 bg-neutral-950/40 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                <span className="text-sm font-semibold text-neutral-100">
                  {i.userName || i.userId}
                  <span className="ml-2 text-xs font-normal text-neutral-500">{i.userType === "mobile" ? `Mobile ${i.userId}` : "Google / email account"}</span>
                </span>
                <span className="text-xs text-neutral-500">{fmtDate(i.createdAt)}</span>
              </div>
              <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-400">
                <Link href={`/quizzes/${i.quizId}`} className="truncate hover:text-white hover:underline" target="_blank">
                  {i.quizTitle || "Deleted test"}
                </Link>
                {i.score != null && i.total ? <span>Score {i.score}/{i.total}</span> : null}
                {i.rating > 0 ? <Stars value={i.rating} /> : null}
              </div>
              <p className="mt-2 whitespace-pre-wrap break-words text-sm text-neutral-200">{i.message}</p>
            </li>
          ))}
        </ul>
        {list.data && <Pager page={list.data.page} pages={list.data.pages} total={list.data.total} onPage={setPage} />}
      </Card>
    </>
  );
}
