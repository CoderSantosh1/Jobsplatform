import { refreshQuizPages } from "@/lib/refresh-pages";
import { NextResponse } from 'next/server';
import { requireAdmin } from '@/lib/admin-guard';
import { buildQuizFacets, bulkStatusFilter, parseQuizListParams, parseQuizStatus, quizListFilter } from '@/lib/admin-quiz-list';
import {
  countQuizzes,
  createQuiz,
  attachQuestions,
  listQuizzes,
  quizGroups,
  setQuizStatus,
  type QuizFilter,
} from '@/lib/sql/quiz-store';

/**
 * Publish or unpublish quizzes in bulk. Admin only.
 * Body: `{ status: "published" | "draft", ids: string[] }` or `{ status, category, subcategory? }`.
 */
export async function PATCH(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as Record<string, unknown>;
  const status = parseQuizStatus(body.status);
  if (!status) return NextResponse.json({ success: false, error: 'status must be "published" or "draft"' }, { status: 400 });
  const target = bulkStatusFilter(body);
  if ('error' in target) return NextResponse.json({ success: false, error: target.error }, { status: 400 });
  try {
    const result = await setQuizStatus(target.filter, status);
    refreshQuizPages();
    return NextResponse.json({ success: true, data: { matched: result.matched, modified: result.modified, status } });
  } catch (error) {
    console.error('Error updating quiz status:', error);
    return NextResponse.json({ success: false, error: 'Failed to update quiz status' }, { status: 500 });
  }
}

export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const body = await request.json();
    const { title, description, category, subcategory, timeLimit, totalMarks, questions } = body;

    // The quiz and its questions are saved together in one transaction.
    const quiz = await createQuiz(
      { title, description, category, subcategory, timeLimit, totalMarks, status: parseQuizStatus(body.status) ?? 'draft' },
      Array.isArray(questions) ? questions : [],
    );
    refreshQuizPages(quiz);

    return NextResponse.json(quiz);
  } catch (error) {
    console.error('Error creating quiz:', error);
    return NextResponse.json(
      { error: 'Failed to create quiz' },
      { status: 500 }
    );
  }
}

/**
 * Admin only.
 * - `?facets=1`: category → subcategory quiz counts, for the Quiz Management filters.
 * - `?page=N` (with optional `limit`, `category`, `subcategory`, `q`, `status`): one page of quizzes with a question
 *   count instead of the questions, plus totals. This is what Quiz Management uses, so it loads in one small request.
 * - no parameters: every quiz with its questions and answers (~12 MB; kept for the older Content page list).
 */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const { searchParams } = new URL(request.url);
  try {
    if (searchParams.get('facets') === '1') {
      const rows = await quizGroups();
      return NextResponse.json({
        success: true,
        data: buildQuizFacets(rows.map((r) => ({ _id: { c: r.category, s: r.subcategory }, count: r.tests, published: r.published }))),
      });
    }
    if (searchParams.has('page')) {
      const params = parseQuizListParams(searchParams);
      const filter: QuizFilter = quizListFilter(params);
      const total = await countQuizzes(filter);
      const pages = Math.max(1, Math.ceil(total / params.limit));
      // Past the last page (e.g. after deletes or an old link): report the last page so the list moves there.
      const page = Math.min(params.page, pages);
      const items = page === params.page ? await listQuizzes(filter, { limit: params.limit, offset: (page - 1) * params.limit }) : [];
      return NextResponse.json({ success: true, data: items, page, limit: params.limit, total, pages });
    }
    // Every quiz with its questions (large; kept for the older Content page list).
    const data = await attachQuestions(await listQuizzes({}));
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error('Error fetching quizzes:', error);
    return NextResponse.json(
      { error: 'Failed to fetch quizzes' },
      { status: 500 }
    );
  }
} 