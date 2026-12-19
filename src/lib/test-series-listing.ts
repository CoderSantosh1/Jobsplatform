// Pure helper for test-series list pages, kept free of JSON and alias imports so unit tests can load it.

/** Exams of a category without the merged ones (paths in `merged` only 308-redirect to another exam page). */
export function withoutMergedSubcategories<T extends { slug: string }>(
  categorySlug: string,
  subcategories: T[],
  merged: ReadonlySet<string>,
): T[] {
  return subcategories.filter((s) => !merged.has(`/test-series/${categorySlug}/${s.slug}`));
}
