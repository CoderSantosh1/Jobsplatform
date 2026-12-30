import { NextResponse } from "next/server";
import { verifyAdminAuthorization } from "@/lib/admin-auth";
import { cleanMessage, isFeedbackStatus } from "@/lib/feedback-rules";
import { addFeedbackMessage, feedbackMessages, findFeedback, markFeedbackRead, setFeedbackStatus } from "@/lib/sql/feedback-store";
import { isObjectIdString } from "@/lib/upload-rules";

export const dynamic = "force-dynamic";

type Ctx = { params: Promise<{ id: string }> };

function adminEmail(request: Request): { email: string } | Response {
  const auth = verifyAdminAuthorization(request.headers.get("authorization"));
  if (auth.ok) return { email: auth.email };
  return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
}

/** One feedback with its chat. Opening it marks the student's messages as read. */
export async function GET(request: Request, { params }: Ctx) {
  const admin = adminEmail(request);
  if (admin instanceof Response) return admin;
  try {
    const { id } = await params;
    const feedback = isObjectIdString(id) ? await findFeedback(id) : null;
    if (!feedback) return NextResponse.json({ success: false, error: "Feedback not found" }, { status: 404 });
    const messages = await feedbackMessages(id);
    if (feedback.adminUnread) await markFeedbackRead(id, "admin");
    return NextResponse.json({ success: true, data: { feedback: { ...feedback, adminUnread: 0 }, messages } });
  } catch (error) {
    console.error("Error loading feedback:", error);
    return NextResponse.json({ success: false, error: "Could not load feedback" }, { status: 500 });
  }
}

/** POST { message } sends a reply to the student; POST { status } marks it open, replied or closed. */
export async function POST(request: Request, { params }: Ctx) {
  const admin = adminEmail(request);
  if (admin instanceof Response) return admin;
  try {
    const { id } = await params;
    const feedback = isObjectIdString(id) ? await findFeedback(id) : null;
    if (!feedback) return NextResponse.json({ success: false, error: "Feedback not found" }, { status: 404 });
    const body = (await request.json().catch(() => null)) as { message?: unknown; status?: unknown } | null;

    if (body?.message !== undefined) {
      const message = cleanMessage(body.message);
      if (!message) return NextResponse.json({ success: false, error: "Please write a reply (up to 1000 characters)" }, { status: 400 });
      await addFeedbackMessage(id, "admin", message, admin.email);
    } else if (isFeedbackStatus(body?.status)) {
      await setFeedbackStatus(id, body.status);
    } else {
      return NextResponse.json({ success: false, error: "Nothing to save" }, { status: 400 });
    }

    const [updated, messages] = await Promise.all([findFeedback(id), feedbackMessages(id)]);
    return NextResponse.json({ success: true, data: { feedback: updated, messages } });
  } catch (error) {
    console.error("Error saving feedback reply:", error);
    return NextResponse.json({ success: false, error: "Could not save" }, { status: 500 });
  }
}
