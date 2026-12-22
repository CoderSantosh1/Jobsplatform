// What a job post may claim: a JobPosting (and an "Apply online open" badge) only while people can actually apply.
// Google's job-posting rules allow the markup only for open positions; a vacancy that is only approved, or whose
// application window starts later, must not carry it.
import { isPastDeadline, parseDate } from "./seo.ts";

export type JobStatus = "closed" | "notification-pending" | "opens-later" | "open";

/** Any job document; only the date fields and notificationPending are read. */
type JobLike = Record<string, unknown>;
type DateField = Date | string | undefined;

const dateField = (value: unknown): DateField =>
  value instanceof Date || typeof value === "string" ? value : undefined;

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

/** The calendar day (YYYY-MM-DD) of a moment in India. */
export function istDay(date: Date): string {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

const pad = (n: number) => String(n).padStart(2, "0");

/**
 * The calendar day (YYYY-MM-DD) an admin wrote, whatever the server's time zone: "2026-12-23" and "23-12-2026" as
 * written, free text such as "23 December 2026" by its local date parts (that is how JavaScript reads it), and a
 * stored Date by its day in India.
 */
export function calendarDay(value: unknown): string | undefined {
  if (value instanceof Date) return Number.isNaN(value.getTime()) ? undefined : istDay(value);
  if (typeof value !== "string") return undefined;
  const text = value.trim();
  if (/^\d{4}-\d{2}-\d{2}/.test(text)) return text.slice(0, 10);
  if (/^\d{1,2}[-/.]\d{1,2}[-/.]\d{4}$/.test(text)) return parseDate(text)?.toISOString().slice(0, 10);
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return undefined;
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** The application start date as a calendar day, when one is set and readable. */
export function applicationStartDay(job: JobLike): string | undefined {
  return calendarDay(job.applicationBeginDate);
}

export function jobStatus(job: JobLike, now: Date = new Date()): JobStatus {
  if (isPastDeadline(dateField(job.lastDateApplyOnline), dateField(job.applicationDeadline))) return "closed";
  if (job.notificationPending === true) return "notification-pending";
  const start = applicationStartDay(job);
  if (start && start > istDay(now)) return "opens-later";
  return "open";
}

/** JobPosting markup is output only for jobs people can apply to now. */
export function mayOutputJobPosting(status: JobStatus): boolean {
  return status === "open";
}
