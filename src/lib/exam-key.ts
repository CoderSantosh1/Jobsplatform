// Pure helpers for the `examKey` that groups posts about one exam (notification → admit card → answer key → result
// → mock test). No database imports, so unit tests and client components can load it.

/** Words that describe the kind of post, not the exam. They are dropped when suggesting a key. */
const POST_WORDS = new Set(
  (
    "recruitment notification notice out released declared apply online form registration admit card hall ticket call letter " +
    "result results answer key keys provisional final revised download link direct check now here exam date dates city slip " +
    "intimation schedule merit list score scorecard marks cut off cutoff counselling admission admissions vacancy vacancies " +
    "post posts for the of and to in on new latest update updates official pdf mock test"
  ).split(" "),
);

const KEY_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

export function isValidExamKey(key: string | undefined | null): boolean {
  return !!key && KEY_RE.test(key) && key.length <= 80;
}

/** Normalise free text typed by the admin into a key slug ("SSC CHSL 2026" → "ssc-chsl-2026"). */
export function normaliseExamKey(text: string | undefined | null): string {
  return String(text ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
}

/**
 * Suggest an exam key from a post title: organisation + exam name + notice number + year, without post-type words.
 * "SSC CHSL Admit Card 2026 Out" → "ssc-chsl-2026"; "RRB Station Master CEN 08/2026 Result" → "rrb-station-master-cen-08-2026".
 * A suggestion only: the admin reviews it before saving.
 */
export function suggestExamKey(title: string | undefined | null): string {
  let text = String(title ?? "").toLowerCase();
  text = text.replace(/\([^)]*\)/g, " "); // bracketed details such as "(T-3)" vary between posts
  text = text.replace(/\b\d[\d,]*\s*\+?\s*(?:posts?|vacanc(?:y|ies)|seats?)\b/g, " ");
  const tokens = text.split(/[^a-z0-9]+/).filter(Boolean);
  const out: string[] = [];
  for (const t of tokens) {
    if (POST_WORDS.has(t)) continue;
    out.push(t);
    // Stop after the exam year: what follows is usually "out for 120 posts" and similar.
    if (/^20\d{2}$/.test(t)) break;
    if (out.length >= 7) break;
  }
  return normaliseExamKey(out.join("-"));
}

/**
 * The exam part of a key, without the year and notice number: "ssc-chsl-2026" → "ssc-chsl",
 * "rrb-station-master-cen-08-2026" → "rrb-station-master". Used to find the exam's test-series page.
 */
export function examKeyBase(key: string): string {
  let parts = normaliseExamKey(key).split("-").filter(Boolean);
  // Trailing years, "27" of "2026-27", notice numbers and words such as "cen", "advt", "no", "phase", "tier".
  const tail = /^(20\d{2}|\d{1,4}|cen|advt|advertisement|no|notice|phase|tier|stage|cycle|batch|set|i|ii|iii|iv)$/;
  while (parts.length > 1 && tail.test(parts[parts.length - 1])) parts = parts.slice(0, -1);
  return parts.join("-");
}

/** Readable exam name from a key: "ssc-chsl-2026" → "SSC CHSL 2026". */
export function examKeyLabel(key: string): string {
  return normaliseExamKey(key)
    .split("-")
    .filter(Boolean)
    .map((w) => (/^\d+$/.test(w) ? w : w.length <= 4 && !/^(of|and|the|for|cum)$/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)))
    .join(" ");
}

type SeriesGroup = { name: string; slug: string; subcategories: { name: string; slug: string; count: number }[] };

/**
 * The test-series exam page for a key: a subcategory whose slug equals the key's exam part, or the longest
 * subcategory slug the exam part starts with (at least two words, e.g. "ssc-cgl" for "ssc-cgl-tier"). Pages in
 * `skip` (merged duplicates) are ignored.
 */
export function matchTestSeries(
  key: string | undefined | null,
  groups: SeriesGroup[],
  skip: Set<string> = new Set(),
): { href: string; name: string } | null {
  if (!isValidExamKey(key)) return null;
  const base = examKeyBase(key!);
  let best: { href: string; name: string; len: number } | null = null;
  for (const g of groups) {
    for (const s of g.subcategories) {
      if (s.count <= 0) continue;
      const href = `/test-series/${g.slug}/${s.slug}`;
      if (skip.has(href)) continue;
      const exact = s.slug === base;
      const prefix = s.slug.includes("-") && base.startsWith(`${s.slug}-`);
      if (!exact && !prefix) continue;
      const len = exact ? Infinity : s.slug.length;
      if (!best || len > best.len) best = { href, name: s.name, len };
    }
  }
  return best ? { href: best.href, name: best.name } : null;
}

/**
 * The key used to find a post's exam page: its saved examKey, or else a key suggested from its title. Most posts
 * have no examKey, so without the fallback they would never link to their mock test. A suggested key is only used
 * to look up the test-series page (an exact or multi-word prefix match), never to group posts.
 */
export function clusterKeyFor(doc: { examKey?: string | null; title?: string | null }): { key: string; saved: boolean } | null {
  const saved = doc.examKey?.trim();
  if (isValidExamKey(saved)) return { key: saved!, saved: true };
  const suggested = suggestExamKey(doc.title);
  return isValidExamKey(suggested) ? { key: suggested, saved: false } : null;
}

/** Mongo regex source matching keys of one exam slug, e.g. "ssc-chsl" → keys "ssc-chsl", "ssc-chsl-2026". */
export function examKeyRegexSource(examSlug: string): string {
  // normaliseExamKey leaves only [a-z0-9-], so nothing needs escaping.
  return `^${normaliseExamKey(examSlug)}(-|$)`;
}
