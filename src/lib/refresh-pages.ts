// Public pages are cached for an hour (`revalidate = 3600`) to stay within Vercel's free ISR and CDN limits.
// Admin writes call these helpers, so a new, edited or deleted post still shows on the next visit.
// They only mark pages as stale: a page is rebuilt when someone opens it. They never fail the admin's save.
import { revalidatePath } from "next/cache";
import { detailPath, testSeriesPath, type Section } from "@/lib/slug";

/** Refresh a post's own page, its list, the homepage and its sitemap. `doc` is the saved or deleted post. */
export function refreshPostPages(section: Section, doc: unknown): void {
  try {
    const d = doc as { _id?: unknown; title?: string } | null;
    if (d?._id) revalidatePath(detailPath(section, { _id: d._id, title: d.title }));
    revalidatePath(`/${section}`);
    revalidatePath(`/sitemaps/${section}.xml`);
    revalidatePath("/");
  } catch (error) {
    console.error("refreshPostPages failed", section, error);
  }
}

/** Refresh the mock-test lists. With a quiz, only its own test-series pages; without one (bulk edits), all of them. */
export function refreshQuizPages(quiz?: { category?: string | null; subcategory?: string | null }): void {
  try {
    revalidatePath("/quizzes");
    revalidatePath("/test-series");
    if (quiz?.category) {
      revalidatePath(testSeriesPath(quiz.category));
      if (quiz.subcategory) revalidatePath(testSeriesPath(quiz.category, quiz.subcategory));
    } else {
      revalidatePath("/test-series/[category]", "page");
      revalidatePath("/test-series/[category]/[sub]", "page");
    }
  } catch (error) {
    console.error("refreshQuizPages failed", error);
  }
}
