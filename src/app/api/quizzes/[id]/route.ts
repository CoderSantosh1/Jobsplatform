import { refreshQuizPages } from "@/lib/refresh-pages";
import { NextResponse } from "next/server";
import { deleteQuiz, getQuizWithQuestions, updateQuiz } from "@/lib/sql/quiz-store";
import { requireAdmin } from '@/lib/admin-guard';
import { verifyAdminAuthorization } from '@/lib/admin-auth';
import { logMongoError } from '@/lib/mongo-error';
import { parseQuizStatus } from '@/lib/admin-quiz-list';
import { getPublicQuiz, invalidateQuizCache } from '@/lib/quiz-cache';

export async function GET(req: any, ctx: any) {
  let quizId: string | undefined;
  let stage = "params";
  try {
    const { id } = await ctx.params;
    quizId = String(id);

    // The admin edit page gets everything, straight from the database, never from the cache.
    if (verifyAdminAuthorization(req.headers.get("authorization")).ok) {
      stage = "query";
      const quiz = await getQuizWithQuestions(quizId);
      if (!quiz) return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
      return NextResponse.json(quiz);
    }

    // Test-takers get the questions without the correct answers, from a 10-minute shared cache, so thousands of
    // people opening the same mock test do not each run a database query.
    stage = "cache";
    const publicQuiz = await getPublicQuiz(quizId);
    if (!publicQuiz) return NextResponse.json({ error: "Quiz not found" }, { status: 404 });
    return NextResponse.json(publicQuiz);
  } catch (error) {
    logMongoError("quiz_fetch_failed", error, { quizId, stage });
    return NextResponse.json(
      { error: "Failed to fetch quiz" },
      { status: 500 }
    );
  }
}

export async function PUT(req: any, ctx: any) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;

    const quizData = await req.json();
    const quiz = await updateQuiz(
      String(id),
      {
        title: quizData.title,
        description: quizData.description,
        category: quizData.category,
        subcategory: quizData.subcategory,
        timeLimit: quizData.timeLimit,
        totalMarks: quizData.totalMarks || 0,
        // Only when the form sends one, so older callers never change a quiz's status by accident.
        status: parseQuizStatus(quizData.status),
      },
      Array.isArray(quizData.questions) ? quizData.questions : [],
    );

    if (!quiz) {
      return NextResponse.json(
        { error: "Quiz not found" },
        { status: 404 }
      );
    }

    invalidateQuizCache(String(id));
    refreshQuizPages();

    return NextResponse.json(quiz);
  } catch (error) {
    console.error("Error updating quiz:", error);
    return NextResponse.json(
      { error: "Failed to update quiz" },
      { status: 500 }
    );
  }
}

export async function DELETE(req: any, ctx: any) {
  const denied = requireAdmin(req);
  if (denied) return denied;
  try {
    const { id } = await ctx.params;

    // The quiz, its questions and its attempts are removed together.
    const deleted = await deleteQuiz(String(id));

    if (!deleted) {
      return NextResponse.json(
        { error: "Quiz not found" },
        { status: 404 }
      );
    }

    invalidateQuizCache(String(id));
    refreshQuizPages();

    return NextResponse.json({ message: "Quiz deleted successfully" });
  } catch (error) {
    console.error("Error deleting quiz:", error);
    return NextResponse.json(
      { error: "Failed to delete quiz" },
      { status: 500 }
    );
  }
}
