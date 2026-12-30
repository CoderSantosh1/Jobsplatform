import { NextResponse } from "next/server";
import { validateEmail } from "@/lib/auth-rules";
import { emailOtpUid, hashOtp, isOtpCodeFormat, normalizeEmail } from "@/lib/email-otp-rules";
import { otpSecret } from "@/lib/email-otp-secret";
import { createFirebaseCustomToken, isCustomTokenConfigured } from "@/lib/firebase-custom-token";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { consumeOtpCode, ensureOtpTables, findUidForEmail } from "@/lib/sql/otp-store";

export const runtime = "nodejs";

const allowIp = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 });

/**
 * Checks a login code. Body: { email, code }. On success returns a Firebase custom token; the browser signs in
 * with it and then finishes through /api/auth/firebase like every other login.
 */
export async function POST(request: Request) {
  if (!allowIp(clientIp(request.headers))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { email?: unknown; code?: unknown } | null;
  const raw = typeof body?.email === "string" ? body.email : "";
  const code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "") : "";
  if (validateEmail(raw)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (!isOtpCodeFormat(code)) return NextResponse.json({ error: "Please enter the 6-digit code from the email." }, { status: 400 });
  const email = normalizeEmail(raw);

  const secret = otpSecret();
  if (!secret || !isCustomTokenConfigured()) {
    return NextResponse.json({ error: "Email login is not available right now. Please continue with Google." }, { status: 503 });
  }

  try {
    await ensureOtpTables();
    if (!(await consumeOtpCode(email, hashOtp(email, code, secret), new Date()))) {
      return NextResponse.json({ error: "This code is wrong or has expired. Please check it or ask for a new code." }, { status: 401 });
    }
    // Same account as an earlier Google or email/password login with this email, if there is one.
    const uid = (await findUidForEmail(email)) ?? emailOtpUid(email);
    const customToken = createFirebaseCustomToken(uid, { srn_email: email });
    return NextResponse.json({ customToken });
  } catch (error) {
    console.error("Email OTP verify error:", error);
    return NextResponse.json({ error: "Could not finish signing in. Please try again." }, { status: 500 });
  }
}
