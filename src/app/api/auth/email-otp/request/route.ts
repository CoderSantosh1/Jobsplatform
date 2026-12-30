import { NextResponse } from "next/server";
import { validateEmail } from "@/lib/auth-rules";
import { isBrevoConfigured, sendBrevoEmail } from "@/lib/brevo";
import { dailyOtpLimit, generateOtpCode, hashOtp, normalizeEmail, otpEmailContent } from "@/lib/email-otp-rules";
import { firebaseAccountExists, isAccountAdminConfigured } from "@/lib/firebase-accounts";
import { otpSecret } from "@/lib/email-otp-secret";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { clearOtpCode, countEmailSent, emailsSentToday, ensureOtpTables, saveOtpCode } from "@/lib/sql/otp-store";

export const runtime = "nodejs";

// Per server instance. The per-email and daily limits in the database are the ones that hold across instances.
const allowIp = createRateLimiter({ limit: 8, windowMs: 10 * 60_000 });

const UNAVAILABLE = "Email sign up is not available right now. Please continue with Google.";

/** Emails a 6-digit code that proves the email before a new email/password account is made. Body: { email }. */
export async function POST(request: Request) {
  if (!allowIp(clientIp(request.headers))) {
    return NextResponse.json({ error: "Too many codes requested. Please wait a few minutes and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as { email?: unknown } | null;
  const raw = typeof body?.email === "string" ? body.email : "";
  const problem = validateEmail(raw);
  if (problem) return NextResponse.json({ error: problem }, { status: 400 });
  const email = normalizeEmail(raw);

  const secret = otpSecret();
  if (!isBrevoConfigured() || !isAccountAdminConfigured() || !secret) {
    console.error("Email OTP is not configured: needs BREVO_API_KEY, BREVO_SENDER_EMAIL and the Firebase service account");
    return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
  }

  try {
    // Checked before spending an email: an existing account logs in with its password or Google instead.
    if (await firebaseAccountExists(email)) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in with your password or Google.", exists: true },
        { status: 409 },
      );
    }
    await ensureOtpTables();
    const now = new Date();
    if ((await emailsSentToday(now)) >= dailyOtpLimit(process.env.EMAIL_OTP_DAILY_LIMIT)) {
      return NextResponse.json({ error: "Too many sign up emails today. Please try again tomorrow or continue with Google." }, { status: 429 });
    }

    const code = generateOtpCode();
    const saved = await saveOtpCode(email, hashOtp(email, code, secret), now);
    if (!saved.ok) {
      return saved.reason === "cooldown"
        ? NextResponse.json(
            { error: `Please wait ${saved.retryAfter} seconds before asking for a new code.`, retryAfter: saved.retryAfter },
            { status: 429 },
          )
        : NextResponse.json({ error: "Too many codes for this email. Please try again after an hour." }, { status: 429 });
    }

    await countEmailSent(now);
    try {
      await sendBrevoEmail(email, otpEmailContent(code));
    } catch (error) {
      console.error("Email OTP send error:", error);
      await clearOtpCode(email, new Date()).catch(() => {});
      return NextResponse.json({ error: "Could not send the code. Please try again or continue with Google." }, { status: 502 });
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Email OTP request error:", error);
    return NextResponse.json({ error: "Something went wrong. Please try again." }, { status: 500 });
  }
}
