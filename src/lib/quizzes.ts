import { sortMockTests } from "@/lib/mock-test-order";
import { cache } from "react";
import { firstQuestions, listCategories, listQuizzes, quizGroups, quizQuestions, type QuizFilter } from "@/lib/sql/quiz-store";
import { slugify } from "@/lib/slug";
import { EXAMS } from "@/lib/exams";
import { findTestLinks, type TestLink } from "@/lib/exam-links";
import { SAMPLE_QUESTION_COUNT, pickSampleQuestions, type SampleQuestion } from "@/lib/sample-questions";

export type QuizSummary = {
  _id: string;
  title: string;
  description: string;
  timeLimit: number;
  totalMarks: number;
  category: string;
  subcategory: string;
  questionCount: number;
  createdAt?: string;
};

export type CategoryGroup = {
  name: string;
  slug: string;
  icon?: string;
  count: number;
  subcategories: { name: string; slug: string; count: number }[];
};

/** Quizzes without their question arrays (the list page used to ship all 1,900 quizzes with questions). */
export async function findQuizzes(match: QuizFilter, limit?: number): Promise<QuizSummary[]> {
  const rows = await listQuizzes(match, { limit });
  return rows.map((q) => ({
    _id: q._id,
    title: q.title,
    description: q.description,
    timeLimit: q.timeLimit ?? 0,
    totalMarks: q.totalMarks ?? 0,
    category: q.category ?? "",
    subcategory: q.subcategory ?? "",
    questionCount: q.questionCount,
    ...(q.createdAt && { createdAt: q.createdAt }),
  }));
}

/** One exam's quizzes (category + subcategory names), cached per request so metadata and page share one query. */
export const findSeriesQuizzes = cache(async (category: string, subcategory: string) => sortMockTests(await findQuizzes({ category, subcategory })));

/** Every category and subcategory that has quizzes, with counts and URL slugs. */
export const getCategoryGroups = cache(async (): Promise<CategoryGroup[]> => {
  const [counts, categories] = await Promise.all([quizGroups(), listCategories()]);
  const icons = new Map(categories.map((c) => [c.name, c.icon]));
  const groups = new Map<string, CategoryGroup>();
  for (const row of counts) {
    const name = row.category?.trim();
    if (!name) continue;
    const group =
      groups.get(name) ??
      { name, slug: slugify(name) || "all", icon: icons.get(name), count: 0, subcategories: [] };
    group.count += row.tests;
    const sub = row.subcategory?.trim();
    if (sub) group.subcategories.push({ name: sub, slug: slugify(sub) || "all", count: row.tests });
    groups.set(name, group);
  }
  const list = [...groups.values()];
  list.forEach((g) => g.subcategories.sort((a, b) => b.count - a.count));
  return list.sort((a, b) => b.count - a.count);
});

/** Free test pages for the exam a post is about (shown under "Related Updates"). Never breaks the page. */
export async function getTestLinks(title: string): Promise<TestLink[]> {
  try {
    return findTestLinks(title, EXAMS, await getCategoryGroups());
  } catch (error) {
    console.error("Could not load test links:", error);
    return [];
  }
}

export async function findCategory(categorySlug: string, subSlug?: string) {
  const groups = await getCategoryGroups();
  const category = groups.find((g) => g.slug === categorySlug);
  if (!category) return null;
  const sub = subSlug ? category.subcategories.find((s) => s.slug === subSlug) : undefined;
  if (subSlug && !sub) return null;
  return { category, sub };
}

/** A few questions from one quiz, shown as text so the page has real, indexable content. */
export async function sampleQuestions(quizId: string, count = 3) {
  const rows = await quizQuestions(quizId, count);
  return rows.map((q) => ({ _id: q._id, text: q.text, options: q.options }));
}

/**
 * Answered sample questions for an exam page, spread over its first few tests (see pickSampleQuestions).
 * Reads a few more rows than needed so invalid or repeated questions can be skipped.
 */
export async function sampleQuestionsWithAnswers(quizIds: string[], count = SAMPLE_QUESTION_COUNT): Promise<SampleQuestion[]> {
  const ids = quizIds.slice(0, 5);
  if (!ids.length) return [];
  const perQuiz = Math.ceil(count / ids.length) + 3;
  const rows = await firstQuestions(ids, perQuiz);
  return pickSampleQuestions(rows, ids, count);
}

/** Link for a category: single-exam categories go straight to that exam (the category URL redirects there). */
export function categoryHref(group: CategoryGroup): string {
  return group.subcategories.length === 1
    ? `/test-series/${group.slug}/${group.subcategories[0].slug}`
    : `/test-series/${group.slug}`;
}
