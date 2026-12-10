import { cache } from "react";
import { searchPosts, type RelatedLink } from "@/lib/content";
import { findCategory, findQuizzes, findSeriesQuizzes, type QuizSummary } from "@/lib/quizzes";
import type { Exam } from "@/lib/exams";
import type { Section } from "@/lib/slug";

function escapeRegex(text: string) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type ExamContent = {
  posts: Record<Section, RelatedLink[]>;
  quizzes: QuizSummary[];
  /** False when nothing on the site matches the exam; such a page is only boilerplate (a "soft 404"). */
  hasContent: boolean;
};

/** Every test in the exam's mapped test series (Exam.testSeries), newest first; empty when unmapped or missing. */
async function examSeriesQuizzes(exam: Exam): Promise<QuizSummary[]> {
  if (!exam.testSeries) return [];
  try {
    const found = await findCategory(exam.testSeries.category, exam.testSeries.sub);
    return found?.sub ? await findSeriesQuizzes(found.category.name, found.sub.name) : [];
  } catch (error) {
    console.error(`test series for ${exam.slug} failed`, error);
    return [];
  }
}

/** Posts and mock tests for an exam landing page. Shared by the page, its metadata and the sitemap. */
export const getExamContent = cache(async (exam: Exam): Promise<ExamContent> => {
  const pattern = exam.search.split(/\s+/).map(escapeRegex).join(".*");
  const [posts, series, matched] = await Promise.all([
    searchPosts(exam.search, 6),
    examSeriesQuizzes(exam),
    findQuizzes(
      { $or: [{ subcategory: { $regex: pattern, $options: "i" } }, { title: { $regex: pattern, $options: "i" } }] },
      8,
    ),
  ]);
  // The exam's own test series in full (this page is the canonical "<exam> mock test" page); other matches as a fallback.
  const quizzes = series.length > 0 ? series : matched;
  const postCount = Object.values(posts).reduce((n, list) => n + list.length, 0);
  return { posts, quizzes, hasContent: postCount > 0 || quizzes.length > 0 };
});
