import { NextResponse } from "next/server";
import { getQuizWithQuestions, listQuizzes } from "@/lib/sql/quiz-store";
import { createAttempt, findClientAttempt, findMobileUserByNumber, scoreTotals, userAttempts } from "@/lib/sql/user-store";
import { rankFromTotals, summarizeAttempts, type AttemptRow } from "@/lib/attempt-stats";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { isClientAttemptId, isMobileNumber, isObjectIdString, isValidAnswerList } from "@/lib/upload-rules";
import { upsertAuthUser, verifyFirebaseRequest } from "@/lib/firebase-auth-server";

// Public endpoint (students log in with their mobile number only), so it is rate limited and validated.
const allow = createRateLimiter({ limit: 20, windowMs: 60_000 });

function validTime(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= Date.now() + 60_000;
}

export async function POST(request: Request) {
  if (!allow(clientIp(request.headers))) {
    return NextResponse.json({ error: "Too many submissions. Please wait a minute." }, { status: 429 });
  }
  try {
    const body = await request.json().catch(() => null);
    const { quizId, userId: bodyUserId, answers, clientAttemptId, startedAt, submittedAt } = (body ?? {}) as {
      quizId?: unknown;
      userId?: unknown;
      answers?: unknown;
      clientAttemptId?: unknown;
      startedAt?: unknown;
      submittedAt?: unknown;
    };
    const authorization = request.headers.get("authorization");
    if (!isObjectIdString(quizId) || (!authorization && !isMobileNumber(bodyUserId))) {
      return NextResponse.json({ error: "Invalid quiz or user" }, { status: 400 });
    }
    if (clientAttemptId !== undefined && !isClientAttemptId(clientAttemptId)) {
      return NextResponse.json({ error: "Invalid attempt id" }, { status: 400 });
    }

    let userId: string;
    if (authorization) {
      // Google / email accounts: the user comes from the verified token, never from the request body.
      const decoded = await verifyFirebaseRequest(authorization);
      if (!decoded) return NextResponse.json({ error: "Please log in again" }, { status: 401 });
      userId = String((await upsertAuthUser(decoded))._id);
    } else {
      // Mobile accounts: only registered students can be scored and ranked (attempts are stored under the number).
      userId = bodyUserId as string;
      const user = await findMobileUserByNumber(userId);
      if (!user) {
        return NextResponse.json({ error: "Please register before submitting a test" }, { status: 401 });
      }
    }

    // The same attempt sent again (double click, refresh, lost response) returns the saved result.
    if (clientAttemptId) {
      const existing = await findClientAttempt(quizId, userId, clientAttemptId);
      if (existing) return NextResponse.json(existing);
    }

    // Fetch the quiz to get the correct answers
    const quiz = await getQuizWithQuestions(quizId);
    if (!quiz) {
      return NextResponse.json(
        { error: "Quiz not found" },
        { status: 404 }
      );
    }
    if (!isValidAnswerList(answers, quiz.questions.length)) {
      return NextResponse.json({ error: "Invalid answers" }, { status: 400 });
    }

    // Calculate score
    let score = 0;
    quiz.questions.forEach((question, index) => {
      if (answers[index] === Number(question.correctAnswer)) {
        score++;
      }
    });

    try {
      const attempt = await createAttempt({
        quizId,
        userId,
        answers,
        score,
        ...(clientAttemptId && {
          clientAttemptId,
          ...(validTime(startedAt) && { clientStartedAt: new Date(startedAt) }),
          ...(validTime(submittedAt) && { clientSubmittedAt: new Date(submittedAt) }),
        }),
      });
      return NextResponse.json(attempt);
    } catch (error) {
      // Two identical requests at the same moment: the unique index lets one through; return that one.
      if (clientAttemptId && (error as { code?: number }).code === 11000) {
        const existing = await findClientAttempt(quizId, userId, clientAttemptId);
        if (existing) return NextResponse.json(existing);
      }
      throw error;
    }
  } catch (error) {
    console.error("Error submitting quiz attempt:", error);
    return NextResponse.json(
      { error: "Failed to submit quiz attempt" },
      { status: 500 }
    );
  }
}

/**
 * One user's test history (newest first) with a small summary of each test, overall stats and leaderboard rank.
 * Attempts are stored with the user's mobile number as `userId`. Never returns other users' attempts or questions.
 */
export async function GET(request: Request) {
  const userId = new URL(request.url).searchParams.get("userId")?.trim();
  if (!userId) {
    return NextResponse.json({ success: false, error: "userId is required" }, { status: 400 });
  }

  try {
    const [attempts, totals] = await Promise.all([userAttempts(userId, 500), scoreTotals()]);

    const quizIds = [...new Set(attempts.map((a) => String(a.quizId)))];
    const quizzes = await listQuizzes({ ids: quizIds.filter((id) => /^[a-f0-9]{24}$/i.test(id)) });
    const byId = new Map(quizzes.map((q) => [String(q._id), q]));

    const rows: AttemptRow[] = attempts.map((a) => {
      const q = byId.get(String(a.quizId));
      return {
        _id: String(a._id),
        quizId: String(a.quizId),
        score: a.score,
        total: q?.questionCount || a.answers?.length || 0,
        completedAt: new Date(a.completedAt ?? a.createdAt ?? Date.now()).toISOString(),
        quiz: q
          ? {
              _id: String(q._id),
              title: q.title,
              category: q.category ?? undefined,
              subcategory: q.subcategory ?? undefined,
              timeLimit: q.timeLimit ?? undefined,
              totalMarks: q.totalMarks ?? undefined,
            }
          : null,
      };
    });

    return NextResponse.json({
      success: true,
      data: {
        attempts: rows,
        stats: summarizeAttempts(rows),
        rank: rankFromTotals(totals, userId),
      },
    });
  } catch (error) {
    console.error("Error fetching quiz attempts:", error);
    return NextResponse.json({ success: false, error: "Failed to fetch quiz attempts" }, { status: 500 });
  }
}
