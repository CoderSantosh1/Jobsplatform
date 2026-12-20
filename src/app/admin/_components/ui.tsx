// Small admin-only UI pieces, dark shadcn-style (the public site's components/ui are left untouched).
import Link from "@/components/AppLink";
import type { LucideIcon } from "lucide-react";
import { AlertCircle, ArrowUpRight } from "lucide-react";

export function PageHeader({ title, subtitle, actions, eyebrow }: { title: string; subtitle?: string; actions?: React.ReactNode; eyebrow?: string }) {
  return (
    <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
      <div>
        {eyebrow && <p className="mb-1 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-400">{eyebrow}</p>}
        <h1 className="text-2xl font-semibold tracking-tight text-white">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-neutral-400">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
    </div>
  );
}

/** Small uppercase label above a group of cards ("NEEDS YOUR ATTENTION"). */
export function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-3 font-mono text-[11px] font-medium uppercase tracking-[0.14em] text-neutral-400">{children}</p>;
}

export function Card({ title, subtitle, icon: Icon, actions, children, className = "" }: {
  title?: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`rounded-xl border border-neutral-800 bg-neutral-900/50 ${className}`}>
      {title && (
        <div className="flex items-start justify-between gap-3 px-5 pb-2 pt-5">
          <div>
            <h2 className="flex items-center gap-2 text-base font-semibold text-white">
              {Icon && <Icon className="h-4 w-4 text-neutral-400" />}
              {title}
            </h2>
            {subtitle && <p className="mt-0.5 text-xs text-neutral-400">{subtitle}</p>}
          </div>
          {actions}
        </div>
      )}
      <div className="p-5 pt-3">{children}</div>
    </section>
  );
}

const TONES = {
  indigo: "bg-indigo-500/15 text-indigo-300",
  blue: "bg-blue-500/15 text-blue-300",
  amber: "bg-amber-500/15 text-amber-300",
  rose: "bg-rose-500/15 text-rose-300",
  emerald: "bg-emerald-500/15 text-emerald-300",
  violet: "bg-violet-500/15 text-violet-300",
  slate: "bg-neutral-800 text-neutral-300",
} as const;
export type Tone = keyof typeof TONES;

export function StatCard({ label, value, hint, icon: Icon, tone = "indigo", href, onClick, active }: {
  label: string;
  value: React.ReactNode;
  hint?: string;
  icon: LucideIcon;
  tone?: Tone;
  href?: string;
  /** Makes the card a button, e.g. to switch what is shown below it. */
  onClick?: () => void;
  active?: boolean;
}) {
  const body = (
    <>
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-lg ${TONES[tone]}`}>
        <Icon className="h-5 w-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-sm text-neutral-300">{label}</p>
        <p className="mt-0.5 text-2xl font-semibold tabular-nums text-white">{value}</p>
        {hint && <p className="mt-0.5 truncate text-xs text-neutral-400">{hint}</p>}
      </div>
      {href && <ArrowUpRight className="h-4 w-4 shrink-0 text-neutral-500 transition-colors group-hover:text-white" />}
    </>
  );
  const cls = "group flex items-start gap-4 rounded-xl border border-neutral-800 bg-neutral-900/50 p-5";
  if (onClick) {
    return (
      <button type="button" onClick={onClick} aria-pressed={active} className={`${cls} w-full text-left transition-colors hover:bg-neutral-900 ${active ? "border-neutral-400" : "hover:border-neutral-700"}`}>
        {body}
      </button>
    );
  }
  return href ? (
    <Link href={href} className={`${cls} transition-colors hover:border-neutral-700 hover:bg-neutral-900`}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

export function Badge({ children, tone = "slate" }: { children: React.ReactNode; tone?: Tone }) {
  return <span className={`inline-flex items-center rounded-md px-2 py-0.5 text-xs font-medium capitalize ${TONES[tone]}`}>{children}</span>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 p-8 text-center">
      <AlertCircle className="h-8 w-8 text-rose-400" />
      <p className="text-sm font-medium text-rose-200">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className="rounded-lg border border-rose-500/40 px-4 py-2 text-sm font-semibold text-rose-200 hover:bg-rose-500/20">
          Try again
        </button>
      )}
    </div>
  );
}

export function EmptyState({ message }: { message: string }) {
  return <p className="py-8 text-center text-sm text-neutral-400">{message}</p>;
}

export function Skeleton({ className = "" }: { className?: string }) {
  return <div className={`animate-pulse rounded-xl bg-neutral-900 ${className}`} />;
}
