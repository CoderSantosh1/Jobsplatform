// Who is asking, for the student side of test feedback. Server only.
// Google / email accounts: the verified Firebase token (never an id from the request).
// Older mobile accounts: the registered mobile number, the same way test attempts are submitted and listed.
import { upsertAuthUser, verifyFirebaseRequest } from "@/lib/firebase-auth-server";
import { findMobileUserByNumber } from "@/lib/sql/user-store";
import { isMobileNumber } from "@/lib/upload-rules";
import type { FeedbackUserType } from "@/lib/sql/feedback-store";

export type FeedbackUser = { userId: string; userType: FeedbackUserType; name: string };

export async function feedbackUser(request: Request, mobile: unknown): Promise<FeedbackUser | null> {
  const authorization = request.headers.get("authorization");
  if (authorization) {
    const decoded = await verifyFirebaseRequest(authorization);
    if (!decoded) return null;
    const user = await upsertAuthUser(decoded);
    return { userId: String(user._id), userType: "account", name: user.name || user.email || "Student" };
  }
  if (!isMobileNumber(mobile)) return null;
  const user = await findMobileUserByNumber(mobile);
  return user ? { userId: mobile, userType: "mobile", name: user.name || "Student" } : null;
}
