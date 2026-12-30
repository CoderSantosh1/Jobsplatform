import { NextResponse } from "next/server";
import { cleanMessage, isRating } from "@/lib/feedback-rules";
import { feedbackUser } from "@/lib/feedback-identity";
import { createFeedback, feedbackMessages, findFeedbackByAttempt, markFeedbackRead, userFeedback } from "@/lib/sql/feedback-store";
import { getQuizWithQuestions } from "@/lib/sql/quiz-store";
import { findAttempt } from "@/lib/sql/user-store";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { isObjectIdString } from "@/lib/upload-rules";

export const dynamic = "force-dynamic";

// Students send feedback after a test result. Public endpoint, so rate limited; only the owner of the attempt may write.
const allow = createRateLimiter({ limit: 10, windowMs: 60_000 });

/**
 * GET ?attemptId=...  the feedback (with the chat) for one of the student's own attempts, or null if none yet.
 * GET (no attemptId)   the student's feedback list, for the profile page.
 * Mobile accounts pass ?userId=<mobile>; Google / email accounts send their Firebase token.
 */
export async function GET(request: Request) {
  const p = new URL(request.url).searchParams;
  try {
    const user = await feedbackUser(request, p.get("userId"));
    if (!user) return NextResponse.json({ success: false, error: "Please log in" }, { status: 401 });

    const attemptId = p.get("attemptId");
    if (attemptId !== null) {
      if (!isObjectIdString(attemptId)) return NextResponse.json({ success: false, error: "Invalid attempt" }, { status: 400 });
      const feedback = await findFeedbackByAttempt(attemptId);
      if (!feedback || feedback.userId !== user.userId) return NextResponse.json({ success: true, data: null });
      const messages = await feedbackMessages(feedback._id);
      if (feedback.userUnread) await markFeedbackRead(feedback._id, "user");
      return NextResponse.json({ success: true, data: { feedback: { ...feedback, userUnread: 0 }, messages } });
    }

    const items = await userFeedback(user.userId);
    return NextResponse.json({ success: true, data: { items } });
  } catch (error) {
    console.error("Error loading feedback:", error);
    return NextResponse.json({ success: false, error: "Could not load feedback" }, { status: 500 });
  }
}

/** POST { attemptId, rating (1-5), message, userId? }  the feedback form shown after a test result. */
export async function POST(request: Request) {
  if (!allow(clientIp(request.headers))) {
    return NextResponse.json({ success: false, error: "Too many messages. Please wait a minute." }, { status: 429 });
  }
  try {
    const body = (await request.json().catch(() => null)) as { attemptId?: unknown; rating?: unknown; message?: unknown; userId?: unknown } | null;
    const attemptId = body?.attemptId;
    const message = cleanMessage(body?.message);
    if (!isObjectIdString(attemptId)) return NextResponse.json({ success: false, error: "Invalid attempt" }, { status: 400 });
    if (!isRating(body?.rating)) return NextResponse.json({ success: false, error: "Please choose a rating" }, { status: 400 });
    if (!message) return NextResponse.json({ success: false, error: "Please write your feedback (up to 1000 characters)" }, { status: 400 });

    const user = await feedbackUser(request, body?.userId);
    if (!user) return NextResponse.json({ success: false, error: "Please log in" }, { status: 401 });

    const attempt = await findAttempt(attemptId);
    if (!attempt || !attempt.quizId || attempt.userId !== user.userId) {
      return NextResponse.json({ success: false, error: "Test result not found" }, { status: 404 });
    }

    const existing = await findFeedbackByAttempt(attemptId);
    if (existing) return NextResponse.json({ success: false, error: "Feedback already sent for this test" }, { status: 409 });

    const quiz = await getQuizWithQuestions(attempt.quizId);
    try {
      const feedback = await createFeedback({
        attemptId,
        quizId: attempt.quizId,
        quizTitle: quiz?.title ?? "",
        userId: user.userId,
        userType: user.userType,
        userName: user.name,
        rating: body!.rating as number,
        score: attempt.score,
        total: quiz?.questions.length ?? attempt.answers.length ?? null,
        message,
      });
      return NextResponse.json({ success: true, data: { feedback, messages: await feedbackMessages(feedback._id) } });
    } catch (error) {
      if ((error as { code?: number }).code === 11000) {
        return NextResponse.json({ success: false, error: "Feedback already sent for this test" }, { status: 409 });
      }
      throw error;
    }
  } catch (error) {
    console.error("Error saving feedback:", error);
    return NextResponse.json({ success: false, error: "Could not send feedback" }, { status: 500 });
  }
}
