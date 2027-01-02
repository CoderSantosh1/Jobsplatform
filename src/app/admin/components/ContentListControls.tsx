"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";

type Row = { _id: string; title: string; organization?: string; status?: string; category?: string };
const PAGE_SIZE = 20;

export function useContentList<T extends Row>(items: T[]) {
  const [query, setQuery] = useState("");
  const [status, setStatus] = useState("");
  const [requestedPage, setPage] = useState(1);
  const needle = query.trim().toLowerCase();
  const filtered = items.filter((item) =>
    (!status || item.status === status) &&
    (!needle || [item.title, item.organization, item.category, item._id].some((s) => s?.toLowerCase().includes(needle))),
  );
  const pages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const page = Math.min(requestedPage, pages);
  return {
    rows: filtered.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE),
    query, status, page, pages, total: filtered.length, count: items.length,
    statuses: [...new Set(items.map((item) => item.status).filter((s): s is string => Boolean(s)))].sort(),
    setQuery: (value: string) => { setQuery(value); setPage(1); },
    setStatus: (value: string) => { setStatus(value); setPage(1); },
    setPage,
  };
}

export function ContentListControls({ list }: { list: ReturnType<typeof useContentList<Row>> }) {
  return (
    <div className="mb-4 space-y-2">
      <div className="flex flex-wrap gap-2">
        <input aria-label="Search posts" placeholder="Search title, organization or ID" className="min-w-0 flex-1 rounded border p-2" value={list.query} onChange={(e) => list.setQuery(e.target.value)} />
        <select aria-label="Filter by status" className="rounded border p-2" value={list.status} onChange={(e) => list.setStatus(e.target.value)}>
          <option value="">All statuses</option>
          {list.statuses.map((status) => <option key={status} value={status}>{status}</option>)}
        </select>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm">
        <span aria-live="polite">{list.total} of {list.count} posts · Page {list.page} of {list.pages}</span>
        <div className="flex gap-2">
          <Button type="button" variant="outline" size="sm" disabled={list.page <= 1} onClick={() => list.setPage(list.page - 1)}>Previous</Button>
          <Button type="button" variant="outline" size="sm" disabled={list.page >= list.pages} onClick={() => list.setPage(list.page + 1)}>Next</Button>
        </div>
      </div>
    </div>
  );
}
