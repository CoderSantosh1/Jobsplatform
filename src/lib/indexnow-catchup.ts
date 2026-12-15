// Daily IndexNow catch-up: once a day, re-send every post that was published or updated in the last 48 hours.
// The per-save submission in indexnow.ts can miss a post (for example when the request to IndexNow fails or is
// cut short), so this run makes sure Bing still hears about it within a day. Pure helpers only; the route is in
// src/app/api/cron/indexnow/route.ts.

export const CATCHUP_HOURS = 48;
/** IndexNow accepts up to 10,000 URLs per request; we never need more than a few hundred. */
export const CATCHUP_MAX_URLS = 1000;

type Entry = { loc: string; lastmod?: Date };

/** URLs whose last change falls within the last `hours` (inclusive), newest first, without repeats. */
export function recentPostUrls(entries: Entry[], now: Date, hours = CATCHUP_HOURS, max = CATCHUP_MAX_URLS): string[] {
  const since = now.getTime() - hours * 60 * 60 * 1000;
  const seen = new Set<string>();
  return entries
    .filter((e) => e.lastmod instanceof Date && !Number.isNaN(e.lastmod.getTime()) && e.lastmod.getTime() >= since)
    .sort((a, b) => (b.lastmod as Date).getTime() - (a.lastmod as Date).getTime())
    .map((e) => e.loc)
    .filter((loc) => !seen.has(loc) && seen.add(loc))
    .slice(0, max);
}

/**
 * Whether a request may run the cron job. With CRON_SECRET set (recommended), Vercel Cron sends
 * "Authorization: Bearer <CRON_SECRET>" and only that is accepted. Without it, only Vercel's cron user agent is
 * accepted; the job only re-sends public post URLs to IndexNow, so a spoofed call can do no harm.
 */
export function isAuthorizedCron(headers: { authorization?: string | null; userAgent?: string | null }, secret?: string): boolean {
  const s = secret?.trim();
  if (s) return headers.authorization === `Bearer ${s}`;
  return /^vercel-cron\//i.test(headers.userAgent ?? "");
}
