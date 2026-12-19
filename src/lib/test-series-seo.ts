// Test-series SEO rules derived from the audited snapshot (read-only).
// Used by /test-series/[category]/[sub], next.config.js redirects, and sitemap filtering.
import snapshot from "./admin-data/test-series-audit.json";
import searchTraffic from "./admin-data/test-series-search-traffic.json";
import { isTestSeriesIndexable, type AuditRow } from "./admin-seo-rules";
import { withoutMergedSubcategories } from "./test-series-listing";

type SnapshotRow = AuditRow;

const rows = (snapshot as unknown as { rows: SnapshotRow[] }).rows;
const byPath = new Map(rows.map((r) => [r.path, r]));

/** 58 duplicate/low-value test-series pages that should be noindexed until exam-specific questions are added. */
export const NOINDEX_TEST_SERIES_PATHS = new Set<string>(
  rows.filter((r) => r.action === "NOINDEX").map((r) => r.path),
);

/** 6 overlapping test-series pages permanently consolidated into their canonical category paths. */
export const CONSOLIDATED_TEST_SERIES_REDIRECTS: {
  source: string;
  destination: string;
  permanent: true;
}[] = rows
  .filter((r) => r.action === "CONSOLIDATE")
  .map((r) => {
    const match = r.reason?.match(/as (\/test-series\/[a-z0-9/-]+)/);
    return match ? { source: r.path, destination: match[1], permanent: true as const } : null;
  })
  .filter((r): r is { source: string; destination: string; permanent: true } => r !== null);

export const CONSOLIDATED_TEST_SERIES_SOURCES = new Set<string>(
  CONSOLIDATED_TEST_SERIES_REDIRECTS.map((r) => r.source),
);

/**
 * The exams of a category that list pages should link to: merged (redirected) exam pages are left out, so the
 * directory and category pages do not link to URLs that only 308-redirect elsewhere.
 */
export function listedSubcategories<T extends { slug: string }>(categorySlug: string, subcategories: T[]): T[] {
  return withoutMergedSubcategories(categorySlug, subcategories, CONSOLIDATED_TEST_SERIES_SOURCES);
}

/**
 * Exam pages that already get search visitors (test-series-search-traffic.json, from GA). They stay indexable unless
 * the audit says the page is a duplicate to noindex or consolidate, or it does not answer 200.
 */
export const SEARCH_PROVEN_TEST_SERIES_PATHS = new Set<string>(
  (searchTraffic as { pages: { path: string }[] }).pages.map((p) => p.path),
);

function isSearchProven(path: string): boolean {
  if (!SEARCH_PROVEN_TEST_SERIES_PATHS.has(path)) return false;
  const row = byPath.get(path);
  return !!row && row.status === 200 && (row.action === "IMPROVE" || row.action === "KEEP");
}

/**
 * Whether a test-series exam page (/test-series/<category>/<exam>) may be indexed, using the audit metrics and
 * isTestSeriesIndexable (thresholds in TEST_SERIES_INDEX_RULES). Pages not in the audit have no evidence of unique
 * content yet, so they stay noindex until the next audit. A single-exam category redirects to its only exam page,
 * so that page inherits the category hub's verdict.
 */
export function isTestSeriesPathIndexable(path: string, opts: { onlyExamInCategory?: boolean } = {}): boolean {
  if (CONSOLIDATED_TEST_SERIES_SOURCES.has(path)) return false;
  if (isTestSeriesIndexable(byPath.get(path))) return true;
  if (isSearchProven(path)) return true;
  if (opts.onlyExamInCategory) {
    const hub = path.split("/").slice(0, 3).join("/");
    return isTestSeriesIndexable(byPath.get(hub));
  }
  return false;
}

export function isTestSeriesNoindex(path: string, opts: { onlyExamInCategory?: boolean } = {}): boolean {
  return !isTestSeriesPathIndexable(path, opts);
}

export function isTestSeriesExcludedFromSitemap(path: string, opts: { onlyExamInCategory?: boolean } = {}): boolean {
  return !isTestSeriesPathIndexable(path, opts);
}
