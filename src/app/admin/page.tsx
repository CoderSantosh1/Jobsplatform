"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "@/components/AppLink";
import {
  AlertTriangle,
  Briefcase,
  ClipboardCheck,
  CreditCard,
  ExternalLink,
  FileCheck2,
  FileText,
  Layers,
  PencilLine,
  Plus,
  RefreshCw,
  Trophy,
} from "lucide-react";
import { adminFetch } from "@/lib/admin-fetch";
import { adminEmail } from "./_components/AdminShell";
import { Badge, Card, ErrorState, PageHeader, SectionLabel, Skeleton, StatCard } from "./_components/ui";

type Row = { id: string; kind: string; label: string; title: string; status: string; date: string; url: string; adminTab: string };
type Overview = {
  generatedAt: string;
  totals: Record<string, { label: string; total: number; statuses: Record<string, number> }>;
  drafts: number;
  testSeriesPages: number;
  activity: ({ day: string } & Record<string, number>)[];
  recent: Row[];
  updated: Row[];
  seo: { auditedAt: string; total: number; counts: Record<string, number> };
};

const KIND_LABELS: Record<string, string> = {
  jobs: "Jobs",
  results: "Results",
  "admit-cards": "Admit Cards",
  "answer-keys": "Answer Keys",
  admissions: "Admissions",
  quizzes: "Mock Tests",
};
/** Bar colour per content type (distribution list and chart tooltip). */
const KIND_COLORS: Record<string, string> = {
  jobs: "bg-blue-400",
  results: "bg-amber-400",
  "admit-cards": "bg-violet-400",
  "answer-keys": "bg-emerald-400",
  admissions: "bg-pink-400",
  quizzes: "bg-sky-400",
};
const fmt = new Intl.NumberFormat("en-IN");
const dateFmt = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" });
const shortDate = (iso: string) => new Date(iso).toLocaleDateString("en-IN", { day: "numeric", month: "short" });

function statusTone(status: string) {
  return status === "published" ? "emerald" : status === "draft" ? "amber" : "slate";
}

const RANGES = [
  { id: "7D", days: 7 },
  { id: "14D", days: 14 },
  { id: "30D", days: 30 },
] as const;

/** One bar per day (total posts created); hover or focus shows the split by content type. */
function ActivityChart({ activity }: { activity: Overview["activity"] }) {
  const [range, setRange] = useState<(typeof RANGES)[number]["id"]>("30D");
  const [hover, setHover] = useState<number | null>(null);
  const days = RANGES.find((r) => r.id === range)!.days;
  const data = activity.slice(-days);
  const prev = activity.length >= days * 2 ? activity.slice(-days * 2, -days) : [];

  const dayTotal = (d: Overview["activity"][number]) => Object.entries(d).reduce((n, [k, v]) => (k === "day" ? n : n + Number(v)), 0);
  const totals = data.map(dayTotal);
  const max = Math.max(1, ...totals);
  const sum = totals.reduce((a, b) => a + b, 0);
  const prevSum = prev.reduce((n, d) => n + dayTotal(d), 0);
  const jobs = data.reduce((n, d) => n + Number(d.jobs ?? 0), 0);
  const busiest = totals.indexOf(Math.max(...totals));
  const ticks = [max, Math.round(max / 2), 0];
  const H = 180;
  const labelEvery = Math.ceil(data.length / 10);
  const change = prev.length && prevSum ? Math.round(((sum - prevSum) / prevSum) * 100) : null;

  return (
    <div>
      <div className="mb-5 flex items-start justify-between gap-4">
        <div className="grid flex-1 grid-cols-3 gap-4">
          <div>
            <p className="text-xs text-neutral-400">Posts created</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
              {fmt.format(sum)}
              {change !== null && (
                <span className={`ml-2 text-xs font-medium ${change >= 0 ? "text-emerald-400" : "text-rose-400"}`}>
                  {change >= 0 ? "+" : ""}
                  {change}%
                </span>
              )}
            </p>
          </div>
          <div>
            <p className="text-xs text-neutral-400">Jobs</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-white">{fmt.format(jobs)}</p>
          </div>
          <div>
            <p className="text-xs text-neutral-400">Busiest day</p>
            <p className="mt-1 text-2xl font-semibold tabular-nums text-white">
              {sum ? fmt.format(totals[busiest]) : 0}
              {sum > 0 && <span className="ml-2 text-xs font-medium text-neutral-400">{shortDate(data[busiest].day)}</span>}
            </p>
          </div>
        </div>
        <div className="flex shrink-0 rounded-lg border border-neutral-800 p-0.5" role="group" aria-label="Range">
          {RANGES.map((r) => (
            <button
              key={r.id}
              type="button"
              onClick={() => setRange(r.id)}
              aria-pressed={range === r.id}
              className={`rounded-md px-2.5 py-1 font-mono text-xs font-medium ${range === r.id ? "bg-neutral-800 text-white" : "text-neutral-400 hover:text-white"}`}
            >
              {r.id}
            </button>
          ))}
        </div>
      </div>

      <div className="relative flex gap-3 border-t border-neutral-800 pt-5">
        <div className="flex flex-col justify-between pb-6 text-right font-mono text-[11px] tabular-nums text-neutral-500" style={{ height: H + 24 }}>
          {ticks.map((t, i) => (
            <span key={i}>{t}</span>
          ))}
        </div>
        <div className="relative flex-1">
          {[0, 0.5, 1].map((f) => (
            <div key={f} className="absolute inset-x-0 border-t border-dashed border-neutral-800" style={{ top: H * f }} />
          ))}
          <div className="relative flex items-end gap-[3px]" style={{ height: H }} role="img" aria-label={`Posts created per day, last ${days} days; ${sum} in total`}>
            {data.map((d, i) => (
              <button
                key={d.day}
                type="button"
                onMouseEnter={() => setHover(i)}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover(i)}
                onBlur={() => setHover(null)}
                aria-label={`${dateFmt(d.day)}: ${totals[i]} posts`}
                className="flex h-full flex-1 items-end"
              >
                <span
                  className={`block w-full rounded-t-[3px] transition-colors ${hover === i ? "bg-white" : "bg-neutral-300"} ${totals[i] ? "" : "opacity-0"}`}
                  style={{ height: `${(totals[i] / max) * 100}%`, minHeight: totals[i] ? 3 : 0 }}
                />
              </button>
            ))}
          </div>
          <div className="mt-2 flex h-4 font-mono text-[11px] text-neutral-500">
            {data.map((d, i) => (
              <span key={d.day} className="flex-1 whitespace-nowrap text-center">
                {i % labelEvery === 0 || i === data.length - 1 ? shortDate(d.day) : ""}
              </span>
            ))}
          </div>
          {hover !== null && (
            <div
              className="pointer-events-none absolute z-10 w-44 -translate-x-1/2 rounded-lg border border-neutral-700 bg-neutral-900 p-3 text-xs shadow-2xl"
              style={{ left: `${((hover + 0.5) / data.length) * 100}%`, bottom: H - (totals[hover] / max) * H + 34 }}
            >
              <p className="font-semibold text-white">{dateFmt(data[hover].day)}</p>
              <p className="mb-1.5 text-neutral-400">{totals[hover]} posts</p>
              {Object.entries(data[hover])
                .filter(([k, v]) => k !== "day" && Number(v) > 0)
                .map(([k, v]) => (
                  <p key={k} className="flex items-center justify-between gap-2 text-neutral-200">
                    <span className="flex items-center gap-1.5">
                      <span className={`h-2 w-2 rounded-sm ${KIND_COLORS[k] ?? "bg-neutral-400"}`} />
                      {KIND_LABELS[k] ?? k}
                    </span>
                    <span className="tabular-nums">{v}</span>
                  </p>
                ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

function Distribution({ totals }: { totals: Overview["totals"] }) {
  const rows = Object.entries(totals).map(([k, v]) => ({ k, label: KIND_LABELS[k] ?? v.label, n: v.total, published: v.statuses.published ?? 0 })).sort((a, b) => b.n - a.n);
  const all = rows.reduce((n, r) => n + r.n, 0);
  return (
    <div>
      {/* Stacked bar of all content */}
      <div className="mb-5 flex h-2.5 overflow-hidden rounded-full bg-neutral-800">
        {rows.map((r) => (
          <div key={r.k} className={KIND_COLORS[r.k] ?? "bg-neutral-500"} style={{ width: `${all ? (100 * r.n) / all : 0}%` }} title={`${r.label}: ${r.n}`} />
        ))}
      </div>
      <ul className="space-y-1">
        {rows.map((r) => (
          <li key={r.k} className="flex items-center gap-3 rounded-lg px-2 py-2 hover:bg-neutral-800/50">
            <span className={`h-2.5 w-2.5 shrink-0 rounded-sm ${KIND_COLORS[r.k] ?? "bg-neutral-500"}`} />
            <span className="flex-1 text-sm text-neutral-200">{r.label}</span>
            <span className="text-xs tabular-nums text-neutral-500">{fmt.format(r.published)} live</span>
            <span className="w-14 text-right text-sm font-medium tabular-nums text-white">{fmt.format(r.n)}</span>
            <span className="w-10 text-right font-mono text-xs tabular-nums text-neutral-400">{all ? Math.round((100 * r.n) / all) : 0}%</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function PostsTable({ rows, dateLabel }: { rows: Row[]; dateLabel: string }) {
  if (!rows.length) return <p className="py-6 text-center text-sm text-neutral-400">Nothing here yet.</p>;
  return (
    <div className="-mx-5 overflow-x-auto">
      <table className="w-full min-w-[640px] text-sm">
        <thead>
          <tr className="border-b border-neutral-800 text-left text-xs font-medium text-neutral-400">
            <th className="px-5 py-2.5 font-medium">Title</th>
            <th className="px-3 py-2.5 font-medium">Type</th>
            <th className="px-3 py-2.5 font-medium">{dateLabel}</th>
            <th className="px-3 py-2.5 font-medium">Status</th>
            <th className="px-5 py-2.5 text-right font-medium">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={`${r.kind}-${r.id}`} className="border-b border-neutral-800/60 last:border-0 hover:bg-neutral-800/40">
              <td className="max-w-[340px] px-5 py-3 font-medium text-neutral-100">
                <span className="line-clamp-2">{r.title}</span>
              </td>
              <td className="px-3 py-3">
                <span className="flex items-center gap-1.5 whitespace-nowrap text-neutral-300">
                  <span className={`h-2 w-2 rounded-sm ${KIND_COLORS[r.kind] ?? "bg-neutral-500"}`} />
                  {r.label}
                </span>
              </td>
              <td className="whitespace-nowrap px-3 py-3 font-mono text-xs tabular-nums text-neutral-400">{dateFmt(r.date)}</td>
              <td className="px-3 py-3">
                <Badge tone={statusTone(r.status)}>{r.status}</Badge>
              </td>
              <td className="px-5 py-3">
                <div className="flex justify-end gap-1">
                  <Link href={`/admin/content?tab=${r.adminTab}`} title="Manage" className="rounded-md p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white">
                    <PencilLine className="h-4 w-4" />
                  </Link>
                  <a href={r.url} target="_blank" rel="noopener noreferrer" title="View on site" className="rounded-md p-2 text-neutral-400 hover:bg-neutral-800 hover:text-white">
                    <ExternalLink className="h-4 w-4" />
                  </a>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const QUICK = [
  { label: "Create Job", href: "/admin/content?tab=jobs", icon: Briefcase, color: "text-blue-400" },
  { label: "Create Result", href: "/admin/content?tab=results", icon: Trophy, color: "text-amber-400" },
  { label: "Create Admit Card", href: "/admin/content?tab=admit-cards", icon: CreditCard, color: "text-violet-400" },
  { label: "Add Answer Key", href: "/admin/content?tab=answer-keys", icon: FileCheck2, color: "text-emerald-400" },
  { label: "Add Test Series", href: "/admin/quizzes/create", icon: Layers, color: "text-sky-400" },
  { label: "SEO Audit", href: "/admin/seo/test-series", icon: ClipboardCheck, color: "text-rose-400" },
];

const SEO_ROWS = [
  ["NOINDEX", "Noindex candidates", "bg-rose-400"],
  ["CONSOLIDATE", "Duplicate URLs to consolidate", "bg-amber-400"],
  ["IMPROVE", "Pages needing better content", "bg-indigo-400"],
  ["NONE (404)", "Already returning 404", "bg-neutral-500"],
] as const;

export default function AdminOverviewPage() {
  const [data, setData] = useState<Overview | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [name, setName] = useState("");

  const load = useCallback(async () => {
    setError("");
    setLoading(true);
    try {
      const res = await adminFetch("/api/admin/overview", { cache: "no-store" });
      const json = await res.json().catch(() => null);
      if (!res.ok || !json?.success) throw new Error(json?.error || "Could not load dashboard data.");
      setData(json.data);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Could not load dashboard data.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    const local = adminEmail().split("@")[0].replace(/[._-]+/g, " ").replace(/\d+/g, "").trim();
    setName(local ? local.replace(/\b\w/g, (c) => c.toUpperCase()) : "Admin");
  }, [load]);

  const t = data?.totals;
  const posts = t ? ["jobs", "results", "admit-cards", "answer-keys", "admissions"].reduce((n, k) => n + (t[k]?.total ?? 0), 0) : 0;
  const seoIssues = data ? (data.seo.counts.NOINDEX ?? 0) + (data.seo.counts.CONSOLIDATE ?? 0) + (data.seo.counts.IMPROVE ?? 0) : 0;
  const today = new Date().toLocaleDateString("en-IN", { weekday: "long", month: "long", day: "numeric" });

  return (
    <div>
      <PageHeader
        eyebrow={today}
        title={`Welcome back${name ? `, ${name}` : ""}`}
        subtitle={data ? `Live data from the database · updated ${new Date(data.generatedAt).toLocaleTimeString("en-IN", { hour: "2-digit", minute: "2-digit" })}` : "Overview of content and SEO"}
        actions={
          <>
            <button
              type="button"
              onClick={load}
              disabled={loading}
              className="flex h-9 items-center gap-2 rounded-lg border border-neutral-800 px-3 text-sm font-medium text-neutral-200 hover:bg-neutral-800 disabled:opacity-60"
            >
              <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
              Refresh
            </button>
            <Link href="/admin/content?tab=jobs" className="flex h-9 items-center gap-2 rounded-lg bg-neutral-100 px-3 text-sm font-medium text-neutral-900 hover:bg-neutral-300">
              <Plus className="h-4 w-4" />
              Create job
            </Link>
          </>
        }
      />

      {error && <ErrorState message={error} onRetry={load} />}

      {!error && (
        <>
          <SectionLabel>Needs your attention</SectionLabel>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {!data ? (
              Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[100px]" />)
            ) : (
              <>
                <StatCard label="Draft content" value={fmt.format(data.drafts)} hint="Across all content types" icon={PencilLine} tone="amber" href="/admin/content" />
                <StatCard label="SEO issues" value={fmt.format(seoIssues)} hint={`Audit of ${dateFmt(data.seo.auditedAt)}`} icon={AlertTriangle} tone="rose" href="/admin/seo/test-series" />
                <StatCard label="Total posts" value={fmt.format(posts)} hint="Jobs, results, admit cards, keys, admissions" icon={FileText} tone="blue" href="/admin/content" />
                <StatCard label="Test series pages" value={fmt.format(data.testSeriesPages)} hint={`${fmt.format(t!.quizzes.total)} mock tests`} icon={Layers} tone="violet" href="/admin/quizzes" />
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {!data ? (
              Array.from({ length: 4 }, (_, i) => <Skeleton key={i} className="h-[100px]" />)
            ) : (
              <>
                <StatCard label="Published jobs" value={fmt.format(t!.jobs.statuses.published ?? 0)} hint={`${fmt.format(t!.jobs.total)} jobs in total`} icon={Briefcase} tone="blue" href="/admin/content?tab=jobs" />
                <StatCard label="Results" value={fmt.format(t!.results.total)} icon={Trophy} tone="amber" href="/admin/content?tab=results" />
                <StatCard label="Admit cards" value={fmt.format(t!["admit-cards"].total)} icon={CreditCard} tone="violet" href="/admin/content?tab=admit-cards" />
                <StatCard label="Answer keys" value={fmt.format(t!["answer-keys"]?.total ?? 0)} icon={FileCheck2} tone="emerald" href="/admin/content?tab=answer-keys" />
              </>
            )}
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card title="Publishing activity" subtitle="Posts created per day, vs previous period" className="xl:col-span-2">
              {data ? <ActivityChart activity={data.activity} /> : <Skeleton className="h-64" />}
            </Card>
            <Card title="Content distribution" subtitle="All posts by type">
              {data ? <Distribution totals={data.totals} /> : <Skeleton className="h-64" />}
            </Card>
          </div>

          <div className="mt-6 grid grid-cols-1 gap-6 xl:grid-cols-3">
            <Card
              title="Recent posts"
              subtitle="Newest content across all types"
              className="xl:col-span-2"
              actions={
                <Link href="/admin/content" className="rounded-lg border border-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-800">
                  View all
                </Link>
              }
            >
              {data ? <PostsTable rows={data.recent} dateLabel="Created" /> : <Skeleton className="h-64" />}
            </Card>
            <div className="space-y-6">
              <Card
                title="SEO issues"
                subtitle={data ? `Test-series audit of ${dateFmt(data.seo.auditedAt)}` : undefined}
                actions={
                  <Link href="/admin/seo/test-series" className="rounded-lg border border-neutral-800 px-3 py-1.5 text-xs font-medium text-neutral-200 hover:bg-neutral-800">
                    View audit
                  </Link>
                }
              >
                {data ? (
                  <ul className="space-y-1.5">
                    {SEO_ROWS.map(([key, label, bar]) => (
                      <li key={key}>
                        <Link
                          href={`/admin/seo/test-series?action=${encodeURIComponent(key)}`}
                          className="flex items-center gap-3 rounded-lg px-2 py-2 text-sm hover:bg-neutral-800/50"
                        >
                          <span className={`h-8 w-1 shrink-0 rounded-full ${bar}`} />
                          <span className="flex-1 text-neutral-200">{label}</span>
                          <span className="font-mono text-sm font-medium tabular-nums text-white">{fmt.format(data.seo.counts[key] ?? 0)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <Skeleton className="h-40" />
                )}
                <p className="mt-3 text-xs text-neutral-500">These are recommendations, not Google&apos;s decisions.</p>
              </Card>
              <Card title="Quick actions">
                <div className="grid grid-cols-2 gap-2">
                  {QUICK.map((q) => (
                    <Link
                      key={q.label}
                      href={q.href}
                      className="flex items-center gap-2 rounded-lg border border-neutral-800 px-3 py-2.5 text-xs font-medium text-neutral-200 hover:border-neutral-700 hover:bg-neutral-800/60 hover:text-white"
                    >
                      <q.icon className={`h-4 w-4 shrink-0 ${q.color}`} />
                      {q.label}
                    </Link>
                  ))}
                </div>
              </Card>
            </div>
          </div>

          <div className="mt-6">
            <Card title="Recently updated" subtitle="Last edited posts">
              {data ? <PostsTable rows={data.updated} dateLabel="Updated" /> : <Skeleton className="h-48" />}
            </Card>
          </div>
        </>
      )}
    </div>
  );
}
