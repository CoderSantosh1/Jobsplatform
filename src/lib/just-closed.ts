import { isPastDeadline, isPastDeadlineBy } from "./seo.ts";

/** Wider than one day, so a missed cron run is made up by the next one. */
export const JUST_CLOSED_DAYS = 3;

type Deadlines = { lastDateApplyOnline?: Date | string; applicationDeadline?: Date | string };

/** Jobs whose last date to apply ended within the last few days. */
export function justClosed<T extends Deadlines>(rows: T[], days = JUST_CLOSED_DAYS): T[] {
  return rows.filter(
    (r) =>
      isPastDeadline(r.lastDateApplyOnline, r.applicationDeadline) &&
      !isPastDeadlineBy(days, r.lastDateApplyOnline, r.applicationDeadline),
  );
}
