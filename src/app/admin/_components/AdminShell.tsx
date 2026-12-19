"use client";

import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import Link from "@/components/AppLink";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { ChevronDown, ChevronRight, ChevronsUpDown, ExternalLink, GraduationCap, LogOut, Menu, PanelLeft, Search, X } from "lucide-react";
import { ADMIN_LOGIN_PATH, ADMIN_TOKEN_KEY } from "@/lib/admin-fetch";
import { NAV, type NavItem } from "./nav";

const COLLAPSE_KEY = "admin_sidebar_hidden";

/** Email of the signed-in admin, read from the JWT payload (display only; the server checks the token). */
export function adminEmail(): string {
  try {
    const token = localStorage.getItem(ADMIN_TOKEN_KEY);
    const payload = token ? JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))) : null;
    return typeof payload?.email === "string" ? payload.email : "";
  } catch {
    return "";
  }
}

/** The nav item (and its group) that matches the current page, for the breadcrumb. */
function useActiveItem(): { group: string; item: NavItem } | null {
  const path = usePathname() ?? "";
  const tab = useSearchParams()?.get("tab") ?? null;
  for (const group of NAV) {
    const item = group.items.find((i) => i.match?.(path, tab));
    if (item) return { group: group.title, item };
  }
  return null;
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const path = usePathname() ?? "";
  const tab = useSearchParams()?.get("tab") ?? null;
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});

  return (
    <nav aria-label="Admin" className="flex-1 overflow-y-auto px-2 pb-4">
      {NAV.map((group) => {
        const closed = collapsed[group.title];
        return (
          <div key={group.title} className="mt-4 first:mt-1">
            <button
              type="button"
              onClick={() => setCollapsed((c) => ({ ...c, [group.title]: !c[group.title] }))}
              className="flex h-8 w-full items-center justify-between rounded-md px-2 text-xs font-medium text-neutral-500 hover:text-neutral-300"
              aria-expanded={!closed}
            >
              {group.title}
              <ChevronDown className={`h-3.5 w-3.5 transition-transform ${closed ? "-rotate-90" : ""}`} />
            </button>
            {!closed && (
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const Icon = item.icon;
                  const active = item.match?.(path, tab) ?? false;
                  if (!item.href) {
                    return (
                      <li key={item.label}>
                        <span className="flex h-8 cursor-not-allowed items-center gap-2.5 rounded-md px-2 text-sm text-neutral-600" title="Planned for a later phase">
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="flex-1 truncate">{item.label}</span>
                          <span className="rounded-md border border-neutral-800 px-1.5 text-[10px] text-neutral-500">Soon</span>
                        </span>
                      </li>
                    );
                  }
                  return (
                    <li key={item.label}>
                      <Link
                        href={item.href}
                        onClick={onNavigate}
                        aria-current={active ? "page" : undefined}
                        className={`flex h-8 items-center gap-2.5 rounded-md px-2 text-sm transition-colors ${
                          active ? "bg-neutral-800 font-medium text-white" : "text-neutral-300 hover:bg-neutral-800/60 hover:text-white"
                        }`}
                      >
                        <Icon className={`h-4 w-4 shrink-0 ${active ? "text-white" : "text-neutral-400"}`} />
                        <span className="truncate">{item.label}</span>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        );
      })}
    </nav>
  );
}

function Brand() {
  return (
    <Link href="/admin" className="mx-2 mt-2 flex items-center gap-2.5 rounded-lg px-2 py-2 hover:bg-neutral-800/60">
      <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-neutral-100 text-neutral-900">
        <GraduationCap className="h-4 w-4" />
      </span>
      <span className="min-w-0 flex-1 leading-tight">
        <span className="block truncate text-sm font-semibold text-white">SarkariResultsNow</span>
        <span className="block text-xs text-neutral-400">Super Admin</span>
      </span>
      <ChevronsUpDown className="h-4 w-4 text-neutral-500" />
    </Link>
  );
}

function UserFooter({ email, onLogout }: { email: string; onLogout: () => void }) {
  return (
    <div className="border-t border-neutral-800 p-2">
      <div className="flex items-center gap-2.5 rounded-lg px-2 py-2">
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-800 text-xs font-semibold uppercase text-neutral-200">
          {(email || "A").slice(0, 2)}
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-sm font-medium text-white">{email || "Admin"}</span>
          <span className="block text-xs text-neutral-500">Administrator</span>
        </span>
        <button type="button" onClick={onLogout} title="Logout" aria-label="Logout" className="rounded-md p-1.5 text-neutral-400 hover:bg-red-500/10 hover:text-red-400">
          <LogOut className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}

function Breadcrumb() {
  const active = useActiveItem();
  return (
    <nav aria-label="Breadcrumb" className="hidden min-w-0 items-center gap-1.5 text-sm sm:flex">
      <Link href="/admin" className="text-neutral-400 hover:text-white">
        Admin
      </Link>
      {active && active.group !== "Dashboard" && (
        <>
          <ChevronRight className="h-3.5 w-3.5 text-neutral-600" />
          <span className="truncate text-neutral-400">{active.group}</span>
        </>
      )}
      <ChevronRight className="h-3.5 w-3.5 text-neutral-600" />
      <span className="truncate font-medium text-white">{active?.item.label === "Overview" ? "Dashboard" : active?.item.label ?? "Page"}</span>
    </nav>
  );
}

/** Ctrl/⌘+K search over the admin pages. */
function QuickSearch() {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [sel, setSel] = useState(0);
  const input = useRef<HTMLInputElement>(null);

  const items = useMemo(() => {
    const all = NAV.flatMap((g) => g.items.filter((i) => i.href).map((i) => ({ ...i, group: g.title })));
    const s = q.trim().toLowerCase();
    return (s ? all.filter((i) => `${i.label} ${i.group}`.toLowerCase().includes(s)) : all).slice(0, 8);
  }, [q]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        setOpen(true);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (href?: string) => {
    if (!href) return;
    setOpen(false);
    setQ("");
    input.current?.blur();
    router.push(href);
  };

  return (
    <div className="relative hidden w-72 md:block">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-500" />
      <input
        ref={input}
        value={q}
        onChange={(e) => {
          setQ(e.target.value);
          setSel(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") (e.preventDefault(), setSel((s) => Math.min(s + 1, items.length - 1)));
          else if (e.key === "ArrowUp") (e.preventDefault(), setSel((s) => Math.max(s - 1, 0)));
          else if (e.key === "Enter") go(items[sel]?.href);
          else if (e.key === "Escape") input.current?.blur();
        }}
        placeholder="Search..."
        aria-label="Search admin pages"
        className="admin-search h-9 w-full rounded-lg border border-neutral-800 bg-neutral-900/60 pl-9 pr-16 text-sm text-white placeholder:text-neutral-500 focus:border-neutral-600 focus:outline-none"
      />
      <kbd className="pointer-events-none absolute right-2 top-1/2 flex -translate-y-1/2 gap-1 text-[10px] font-medium text-neutral-400">
        <span className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-0.5">Ctrl</span>
        <span className="rounded border border-neutral-700 bg-neutral-800 px-1.5 py-0.5">K</span>
      </kbd>
      {open && items.length > 0 && (
        <ul className="absolute left-0 right-0 top-11 z-50 max-h-80 overflow-y-auto rounded-lg border border-neutral-800 bg-neutral-900 p-1 shadow-2xl">
          {items.map((i, n) => (
            <li key={i.label}>
              <button
                type="button"
                onMouseDown={(e) => (e.preventDefault(), go(i.href))}
                onMouseEnter={() => setSel(n)}
                className={`flex w-full items-center gap-2.5 rounded-md px-2 py-1.5 text-left text-sm ${n === sel ? "bg-neutral-800 text-white" : "text-neutral-300"}`}
              >
                <i.icon className="h-4 w-4 text-neutral-400" />
                <span className="flex-1 truncate">{i.label}</span>
                <span className="text-xs text-neutral-500">{i.group}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** Admin-only frame (dark, shadcn-style): sidebar, top bar and mobile drawer. Not used by any public page. */
export default function AdminShell({ children }: { children: React.ReactNode }) {
  const path = usePathname() ?? "";
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [hidden, setHidden] = useState(false);
  const [email, setEmail] = useState("");
  const [ready, setReady] = useState(false);
  const isLogin = path.startsWith(ADMIN_LOGIN_PATH);

  useEffect(() => {
    setHidden(localStorage.getItem(COLLAPSE_KEY) === "1");
  }, []);

  useEffect(() => {
    if (isLogin) return;
    // Client-side gate for the UI only; every admin API still verifies the token on the server.
    if (!localStorage.getItem(ADMIN_TOKEN_KEY)) {
      router.replace(ADMIN_LOGIN_PATH);
      return;
    }
    setEmail(adminEmail());
    setReady(true);
  }, [isLogin, router, path]);

  if (isLogin) return <div className="admin-dark min-h-screen bg-neutral-950 text-neutral-100">{children}</div>;

  const logout = async () => {
    await fetch("/api/admin/logout", { method: "POST" }).catch(() => {});
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    router.push(ADMIN_LOGIN_PATH);
  };

  const toggleSidebar = () => {
    if (typeof window !== "undefined" && window.innerWidth < 1024) return setOpen(true);
    setHidden((h) => {
      localStorage.setItem(COLLAPSE_KEY, h ? "0" : "1");
      return !h;
    });
  };

  return (
    <div className="admin-dark min-h-screen bg-neutral-950 text-neutral-100">
      {/* Desktop sidebar */}
      <aside className={`fixed inset-y-0 left-0 z-30 w-64 flex-col border-r border-neutral-800 bg-neutral-950 ${hidden ? "hidden" : "hidden lg:flex"}`}>
        <Brand />
        <Suspense fallback={null}>
          <Sidebar />
        </Suspense>
        <UserFooter email={email} onLogout={logout} />
      </aside>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu">
          <div className="absolute inset-0 bg-black/60" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col border-r border-neutral-800 bg-neutral-950 shadow-2xl">
            <div className="flex items-center justify-between pr-2">
              <div className="flex-1">
                <Brand />
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Close menu" className="mt-2 rounded-md p-2 text-neutral-400 hover:bg-neutral-800">
                <X className="h-5 w-5" />
              </button>
            </div>
            <Suspense fallback={null}>
              <Sidebar onNavigate={() => setOpen(false)} />
            </Suspense>
            <UserFooter email={email} onLogout={logout} />
          </aside>
        </div>
      )}

      <div className={hidden ? "" : "lg:pl-64"}>
        <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-neutral-800 bg-neutral-950/80 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={toggleSidebar} aria-label="Toggle sidebar" className="rounded-md p-1.5 text-neutral-400 hover:bg-neutral-800 hover:text-white">
            <PanelLeft className="hidden h-4 w-4 lg:block" />
            <Menu className="h-5 w-5 lg:hidden" />
          </button>
          <span className="hidden h-4 w-px bg-neutral-800 sm:block" />
          <Suspense fallback={null}>
            <Breadcrumb />
          </Suspense>
          <div className="flex-1" />
          <QuickSearch />
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            title="View site"
            className="flex h-9 items-center gap-1.5 rounded-lg border border-neutral-800 px-3 text-sm text-neutral-300 hover:bg-neutral-800 hover:text-white"
          >
            <ExternalLink className="h-4 w-4" />
            <span className="hidden sm:inline">View site</span>
          </a>
          <span
            title={email || "Admin"}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-700 bg-neutral-800 text-xs font-semibold uppercase text-neutral-200"
          >
            {(email || "A").slice(0, 2)}
          </span>
        </header>
        <main className="mx-auto max-w-[1400px] px-4 py-6 sm:px-6 lg:px-8">
          {ready ? children : <div className="h-40 animate-pulse rounded-xl bg-neutral-900" />}
        </main>
      </div>
    </div>
  );
}
