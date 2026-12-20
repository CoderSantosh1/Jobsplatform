"use client";
// Student list and the side panel that shows the details of the admin or student that was clicked.
import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { percentOf, summarizeAttempts, type AttemptRow } from "@/lib/attempt-stats";
import { Badge, Card, ErrorState, Skeleton } from "../_components/ui";
import { Pager, SearchBox, SelectBox, Table, fmtDate, useAdminJson } from "../_components/kit";

type StudentType = "account" | "mobile";

type Student = {
  id: string;
  name: string;
  email: string;
  mobile: string;
  provider: string;
  emailVerified: boolean;
  firebaseUid: string;
  createdAt: string | null;
  lastLoginAt: string | null;
};

export function DetailPanel({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50" role="dialog" aria-modal="true" aria-label={title}>
      <div className="absolute inset-0 bg-black/60" onClick={onClose} />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-lg flex-col border-l border-neutral-800 bg-neutral-950 shadow-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-neutral-800 px-5 py-4">
          <h2 className="truncate text-base font-semibold text-white">{title}</h2>
          <button type="button" autoFocus onClick={onClose} aria-label="Close details" className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="flex-1 space-y-6 overflow-y-auto p-5">{children}</div>
      </aside>
    </div>
  );
}

export function Fields({ rows }: { rows: [string, React.ReactNode][] }) {
  return (
    <dl className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 text-sm">
      {rows.map(([label, value]) => (
        <div key={label} className="flex gap-3 px-4 py-2.5">
          <dt className="w-32 shrink-0 text-neutral-400">{label}</dt>
          <dd className="min-w-0 flex-1 break-words text-neutral-100">{value || "—"}</dd>
        </div>
      ))}
    </dl>
  );
}

function StudentDetails({ type, id }: { type: StudentType; id: string }) {
  const { data, error, loading, reload } = useAdminJson<{
    student: Student;
    stats: ReturnType<typeof summarizeAttempts>;
    attempts: AttemptRow[];
  }>(`/api/admin/users/students?type=${type}&id=${id}`);

  if (error) return <ErrorState message={error} onRetry={reload} />;
  if (loading || !data) return <Skeleton className="h-64" />;
  const { student, stats, attempts } = data;

  return (
    <>
      <Fields
        rows={[
          ["Name", student.name],
          ...(type === "account"
            ? ([
                ["Email", student.email],
                ["Email verified", student.emailVerified ? "Yes" : "No"],
                ["Sign-in method", student.provider],
                ["Last login", fmtDate(student.lastLoginAt)],
                ["Firebase ID", student.firebaseUid],
              ] as [string, React.ReactNode][])
            : ([["Mobile", student.mobile]] as [string, React.ReactNode][])),
          ["Joined", fmtDate(student.createdAt)],
          ["Account ID", student.id],
        ]}
      />
      <Fields
        rows={[
          ["Tests taken", `${stats.testsTaken} (${stats.uniqueTests} different)`],
          ["Average score", `${stats.averagePercent}%`],
          ["Best score", `${stats.bestPercent}%`],
          ["Correct answers", `${stats.totalCorrect} / ${stats.totalQuestions}`],
        ]}
      />
      <div>
        <h3 className="mb-2 text-sm font-semibold text-white">Recent tests</h3>
        {attempts.length === 0 ? (
          <p className="text-sm text-neutral-400">No test taken yet.</p>
        ) : (
          <ul className="divide-y divide-neutral-800 rounded-xl border border-neutral-800 text-sm">
            {attempts.map((a) => (
              <li key={a._id} className="flex items-start justify-between gap-3 px-4 py-2.5">
                <span className="min-w-0">
                  <span className="block break-words text-neutral-100">{a.quiz?.title ?? "Deleted test"}</span>
                  <span className="block text-xs text-neutral-400">{fmtDate(a.completedAt)}</span>
                </span>
                <span className="shrink-0 tabular-nums text-neutral-100">
                  {a.score}/{a.total} · {percentOf(a.score, a.total)}%
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}

export function Students() {
  const [type, setType] = useState<StudentType>("account");
  const [input, setInput] = useState("");
  const [q, setQ] = useState("");
  const [page, setPage] = useState(0);
  const [selected, setSelected] = useState<Student | null>(null);

  // Search after typing pauses, so each key press is not a database query.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQ(input.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(timer);
  }, [input]);

  const { data, error, loading, reload } = useAdminJson<{ items: Student[]; total: number; page: number; pages: number }>(
    `/api/admin/users/students?type=${type}&page=${page}&q=${encodeURIComponent(q)}`,
  );
  const contact = type === "mobile" ? "Mobile" : "Email";

  return (
    <Card title="Students" subtitle="Click a student to see their details.">
      <div className="mb-4 flex flex-wrap gap-3">
        <SearchBox value={input} onChange={setInput} placeholder={`Search name or ${contact.toLowerCase()}`} />
        <SelectBox
          label="Account type"
          value={type}
          onChange={(v) => {
            setType(v as StudentType);
            setPage(0);
          }}
          options={[
            { value: "account", label: "Google / Email" },
            { value: "mobile", label: "Mobile number" },
          ]}
        />
      </div>
      {error ? (
        <ErrorState message={error} onRetry={reload} />
      ) : loading || !data ? (
        <Skeleton className="h-48" />
      ) : (
        <>
          <Table head={["Name", contact, "Joined"]} empty={data.items.length === 0}>
            {data.items.map((s) => (
              <tr key={s.id} onClick={() => setSelected(s)} className="cursor-pointer hover:bg-slate-50">
                <td className="px-5 py-3">
                  <button type="button" className="text-left font-medium text-slate-900 hover:underline">
                    {s.name || "(no name)"}
                  </button>
                </td>
                <td className="px-5 py-3 text-slate-600">
                  {(type === "mobile" ? s.mobile : s.email) || "—"}
                  {s.emailVerified && (
                    <span className="ml-2">
                      <Badge tone="emerald">verified</Badge>
                    </span>
                  )}
                </td>
                <td className="px-5 py-3 text-slate-600">{fmtDate(s.createdAt)}</td>
              </tr>
            ))}
          </Table>
          <Pager page={data.page} pages={data.pages} total={data.total} onPage={setPage} />
        </>
      )}
      {selected && (
        <DetailPanel title={selected.name || "Student"} onClose={() => setSelected(null)}>
          <StudentDetails type={type} id={selected.id} />
        </DetailPanel>
      )}
    </Card>
  );
}
