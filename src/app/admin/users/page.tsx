"use client";

import { useState } from "react";
import { ShieldCheck, UserRound, Users } from "lucide-react";
import { Badge, Card, ErrorState, PageHeader, Skeleton, StatCard } from "../_components/ui";
import { Note, Table, fmtDate, useAdminJson } from "../_components/kit";
import { DetailPanel, Fields, Students } from "./_details";

type Data = {
  loginAdmin: { email: string; source: string };
  currentEmail: string;
  stored: { id: string; email: string; name: string; role: string; createdAt: string | null; canLogIn: boolean }[];
  siteUsers: { total: number; email: number; mobile: number; last30Days: number };
};

export default function AdminUsers() {
  const { data, error, loading, reload } = useAdminJson<Data>("/api/admin/users");
  const [admin, setAdmin] = useState<{ email: string; rows: [string, React.ReactNode][] } | null>(null);
  const [view, setView] = useState<"admins" | "students">("admins");

  const openLoginAdmin = (d: Data) =>
    setAdmin({
      email: d.loginAdmin.email,
      rows: [
        ["Email", d.loginAdmin.email],
        ["Role", "Administrator"],
        ["Source", d.loginAdmin.source],
        ["Can sign in", "Yes"],
      ],
    });
  const openStored = (a: Data["stored"][number]) =>
    setAdmin({
      email: a.email,
      rows: [
        ["Email", a.email],
        ["Name", a.name],
        ["Role", a.role],
        ["Source", "Database record"],
        ["Created", fmtDate(a.createdAt)],
        ["Can sign in", a.canLogIn ? "Yes" : "No (not used by sign-in)"],
        ["Record ID", a.id],
      ],
    });

  return (
    <>
      <PageHeader title="Admin Users" subtitle="Who can sign in to this admin panel, and how many students have site accounts." />
      <Note>
        Admin sign-in uses the ADMIN_EMAIL and ADMIN_PASSWORD settings of the server. To change the admin, update those settings in
        your hosting dashboard (Vercel / Netlify) and redeploy. Passwords are never shown here.
      </Note>
      {error && <ErrorState message={error} onRetry={reload} />}
      {loading && !data && <Skeleton className="h-64" />}
      {data && (
        <div className="space-y-6">
          <div className="grid gap-4 sm:grid-cols-3">
            <StatCard label="Admins who can sign in" value={1} icon={ShieldCheck} onClick={() => setView("admins")} active={view === "admins"} />
            <StatCard label="Student accounts" value={data.siteUsers.total.toLocaleString("en-IN")} hint={`Email: ${data.siteUsers.email.toLocaleString("en-IN")} · Mobile: ${data.siteUsers.mobile.toLocaleString("en-IN")}`} icon={Users} tone="blue" onClick={() => setView("students")} active={view === "students"} />
            <StatCard label="New students (30 days)" value={data.siteUsers.last30Days.toLocaleString("en-IN")} icon={UserRound} tone="emerald" />
          </div>
          {view === "admins" ? (
            <Card title="Admin accounts">
              <Table head={["Email", "Name", "Role", "Source", "Can sign in"]}>
                <tr onClick={() => openLoginAdmin(data)} className="cursor-pointer hover:bg-slate-50">
                  <td className="px-5 py-3 font-medium text-slate-900">
                    <button type="button" className="mr-2 text-left hover:underline">
                      {data.loginAdmin.email}
                    </button>
                    {data.loginAdmin.email.toLowerCase() === data.currentEmail.toLowerCase() && <Badge tone="indigo">you</Badge>}
                  </td>
                  <td className="px-5 py-3 text-slate-500">—</td>
                  <td className="px-5 py-3">
                    <Badge tone="violet">Administrator</Badge>
                  </td>
                  <td className="px-5 py-3 text-slate-600">{data.loginAdmin.source}</td>
                  <td className="px-5 py-3">
                    <Badge tone="emerald">yes</Badge>
                  </td>
                </tr>
                {data.stored.map((a) => (
                  <tr key={a.id} onClick={() => openStored(a)} className="cursor-pointer hover:bg-slate-50">
                    <td className="px-5 py-3 text-slate-900">
                      <button type="button" className="text-left hover:underline">
                        {a.email}
                      </button>
                    </td>
                    <td className="px-5 py-3 text-slate-600">{a.name}</td>
                    <td className="px-5 py-3">
                      <Badge>{a.role}</Badge>
                    </td>
                    <td className="px-5 py-3 text-slate-600">Database record · {fmtDate(a.createdAt)}</td>
                    <td className="px-5 py-3">{a.canLogIn ? <Badge tone="emerald">yes</Badge> : <Badge tone="slate">no (not used by sign-in)</Badge>}</td>
                  </tr>
                ))}
              </Table>
            </Card>
          ) : (
            <Students />
          )}
        </div>
      )}
      {admin && (
        <DetailPanel title={admin.email} onClose={() => setAdmin(null)}>
          <Fields rows={admin.rows} />
        </DetailPanel>
      )}
    </>
  );
}
