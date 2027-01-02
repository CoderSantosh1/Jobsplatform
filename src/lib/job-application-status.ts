import { parseDate } from "./seo.ts";

type DateValue = Date | string | null | undefined;
type JobDates = {
  applicationBeginDate?: DateValue;
  lastDateApplyOnline?: DateValue;
  applicationDeadline?: DateValue;
};

/** Compare calendar dates in India, rather than the server's local time zone. */
export function jobApplicationStatus(job: JobDates, now = new Date()): "closed" | "upcoming" | "open" | "unknown" {
  const day = (date: Date) => date.toLocaleDateString("en-CA", { timeZone: "Asia/Kolkata" });
  const today = day(now);
  const start = parseDate(job.applicationBeginDate);
  const end = parseDate(job.lastDateApplyOnline) ?? parseDate(job.applicationDeadline);
  if (end && day(end) < today) return "closed";
  if (start && day(start) > today) return "upcoming";
  if (start && end) return "open";
  return "unknown";
}
