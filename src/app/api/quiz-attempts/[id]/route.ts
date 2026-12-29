import { NextResponse } from "next/server";
import { deleteQuiz, getQuizWithQuestions, updateQuiz } from "@/lib/sql/quiz-store";
import { findAttempt } from "@/lib/sql/user-store";
import { requireAdmin } from '@/lib/admin-guard';
import { invalidateQuizCache } from '@/lib/quiz-cache';

type Params = { id: string };

async function getParams(params: Promise<Params>) {
  return await params;
}

export async function GET(
  request: any,
  { params }: { params: Promise<Params> }
) {
  try {
    const { id } = await getParams(params);

    const attempt = await findAttempt(id);

    if (!attempt) {
      return NextResponse.json(
        { error: "Quiz attempt not found" },
        { status: 404 }
      );
    }

    // The attempt with its test and the test's questions (with answers, to show the result), as before.
    const quiz = attempt.quizId ? await getQuizWithQuestions(attempt.quizId) : null;
    return NextResponse.json({ ...attempt, quizId: quiz });
  } catch (error) {
    console.error("Error fetching quiz attempt:", error);
    return NextResponse.json(
      { error: "Failed to fetch quiz attempt" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: any,
  { params }: { params: Promise<Params> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const { id } = await getParams(params);

    const quizData = await request.json();
    const quiz = await updateQuiz(
      id,
      {
        title: quizData.title,
        description: quizData.description,
        category: quizData.category,
        subcategory: quizData.subcategory,
        timeLimit: quizData.timeLimit,
        totalMarks: quizData.totalMarks || 0,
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
    return NextResponse.json(quiz);
  } catch (error) {
    console.error("Error updating quiz:", error);
    return NextResponse.json(
      { error: "Failed to update quiz" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: any,
  { params }: { params: Promise<Params> }
) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const { id } = await getParams(params);

    // The quiz, its questions and its attempts are removed together.
    if (!(await deleteQuiz(id))) {
      return NextResponse.json(
        { error: "Quiz not found" },
        { status: 404 }
      );
    }
    invalidateQuizCache(String(id));

    return NextResponse.json({ message: "Quiz deleted successfully" });
  } catch (error) {
    console.error("Error deleting quiz:", error);
    return NextResponse.json(
      { error: "Failed to delete quiz" },
      { status: 500 }
    );
  }
}
