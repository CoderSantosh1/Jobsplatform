import { NextResponse } from "next/server";
import { cleanMessage } from "@/lib/feedback-rules";
import { feedbackUser } from "@/lib/feedback-identity";
import { addFeedbackMessage, feedbackMessages, findFeedback } from "@/lib/sql/feedback-store";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { isObjectIdString } from "@/lib/upload-rules";

export const dynamic = "force-dynamic";

const allow = createRateLimiter({ limit: 20, windowMs: 60_000 });

/** POST { message, userId? }  the student's reply in their own feedback chat. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  if (!allow(clientIp(request.headers))) {
    return NextResponse.json({ success: false, error: "Too many messages. Please wait a minute." }, { status: 429 });
  }
  try {
    const { id } = await params;
    if (!isObjectIdString(id)) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });
    const body = (await request.json().catch(() => null)) as { message?: unknown; userId?: unknown } | null;
    const message = cleanMessage(body?.message);
    if (!message) return NextResponse.json({ success: false, error: "Please write a message (up to 1000 characters)" }, { status: 400 });

    const user = await feedbackUser(request, body?.userId);
    if (!user) return NextResponse.json({ success: false, error: "Please log in" }, { status: 401 });

    const feedback = await findFeedback(id);
    if (!feedback || feedback.userId !== user.userId) return NextResponse.json({ success: false, error: "Not found" }, { status: 404 });

    await addFeedbackMessage(id, "user", message);
    const [updated, messages] = await Promise.all([findFeedback(id), feedbackMessages(id)]);
    return NextResponse.json({ success: true, data: { feedback: updated, messages } });
  } catch (error) {
    console.error("Error sending feedback message:", error);
    return NextResponse.json({ success: false, error: "Could not send message" }, { status: 500 });
  }
}
