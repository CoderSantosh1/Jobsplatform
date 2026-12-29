// Helpers for the admin Quiz Management list: request parameters, filters and the
// category → subcategory counts for the filters. Pure functions only, so unit tests can load this file directly.

export const QUIZ_PAGE_SIZES = [12, 24, 48, 96] as const;
export const DEFAULT_QUIZ_PAGE_SIZE = 24;

export type QuizListParams = {
  page: number;
  limit: number;
  category: string;
  subcategory: string;
  q: string;
  status: "" | "published" | "draft";
};

/** Read and clamp the list parameters from a request URL. */
export function parseQuizListParams(searchParams: URLSearchParams): QuizListParams {
  const page = Math.max(1, Math.floor(Number(searchParams.get("page"))) || 1);
  const rawLimit = Math.floor(Number(searchParams.get("limit"))) || DEFAULT_QUIZ_PAGE_SIZE;
  const limit = Math.min(100, Math.max(1, rawLimit));
  const status = searchParams.get("status");
  return {
    page,
    limit,
    category: (searchParams.get("category") ?? "").trim().slice(0, 200),
    subcategory: (searchParams.get("subcategory") ?? "").trim().slice(0, 200),
    q: (searchParams.get("q") ?? "").trim().slice(0, 200),
    status: status === "published" || status === "draft" ? status : "",
  };
}

/** Filter for the list: exact category / subcategory, status, and a case-insensitive title or description search. */
export function quizListFilter(p: Pick<QuizListParams, "category" | "subcategory" | "q" | "status">): {
  category?: string;
  subcategory?: string;
  status?: QuizStatus;
  q?: string;
} {
  return {
    ...(p.category && { category: p.category }),
    ...(p.subcategory && { subcategory: p.subcategory }),
    ...(p.status && { status: p.status }),
    ...(p.q && { q: p.q }),
  };
}

export type QuizStatus = "published" | "draft";

/** "published" or "draft", or null for anything else. */
export function parseQuizStatus(value: unknown): QuizStatus | null {
  return value === "published" || value === "draft" ? value : null;
}

/**
 * Filter for a bulk status change: either explicit quiz ids, or a whole category (optionally one subcategory).
 * Never "every quiz": a bulk change must name what it applies to.
 */
export function bulkStatusFilter(body: {
  ids?: unknown;
  category?: unknown;
  subcategory?: unknown;
}): { filter: { ids?: string[]; category?: string; subcategory?: string } } | { error: string } {
  if (Array.isArray(body.ids)) {
    const ids = body.ids.filter((id): id is string => typeof id === "string" && /^[a-f0-9]{24}$/i.test(id));
    if (!ids.length || ids.length !== body.ids.length) return { error: "ids must be quiz ids" };
    if (ids.length > 500) return { error: "At most 500 quizzes at a time" };
    return { filter: { ids } };
  }
  const category = typeof body.category === "string" ? body.category.trim() : "";
  if (!category) return { error: "Choose quizzes or a category" };
  const subcategory = typeof body.subcategory === "string" ? body.subcategory.trim() : "";
  return { filter: subcategory ? { category, subcategory } : { category } };
}

export type QuizFacetCount = { name: string; count: number; published: number };
export type QuizFacet = QuizFacetCount & { subcategories: QuizFacetCount[] };

/** Turn the grouped counts into sorted categories with their subcategories. Blank names are left out. */
export function buildQuizFacets(
  rows: { _id: { c?: string | null; s?: string | null }; count: number; published?: number }[],
): QuizFacet[] {
  const map = new Map<string, QuizFacet>();
  for (const r of rows) {
    const c = (r._id?.c ?? "").trim();
    if (!c) continue;
    const published = r.published ?? 0;
    const facet = map.get(c) ?? { name: c, count: 0, published: 0, subcategories: [] };
    facet.count += r.count;
    facet.published += published;
    const s = (r._id?.s ?? "").trim();
    if (s) {
      const sub = facet.subcategories.find((x) => x.name === s);
      if (sub) {
        sub.count += r.count;
        sub.published += published;
      } else facet.subcategories.push({ name: s, count: r.count, published });
    }
    map.set(c, facet);
  }
  const byName = (a: { name: string }, b: { name: string }) => a.name.localeCompare(b.name);
  return [...map.values()].sort(byName).map((f) => ({ ...f, subcategories: f.subcategories.sort(byName) }));
}
