import { formatDate, parseDate } from "./seo.ts";

/** Missing dates are not dates: never display Invalid Date or the epoch. */
export function adminDateLabel(value?: string | Date | null): string {
  return formatDate(value) || "Not specified";
}

export function dateInputValue(value?: string | Date | null): string {
  const date = parseDate(value);
  return date ? date.toISOString().slice(0, 10) : "";
}
