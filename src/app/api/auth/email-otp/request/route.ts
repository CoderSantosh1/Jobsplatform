import { NextResponse } from "next/server";
import { validateEmail } from "@/lib/auth-rules";
import { isBrevoConfigured, sendBrevoEmail } from "@/lib/brevo";
import { dailyOtpLimit, generateOtpCode, hashOtp, normalizeEmail, otpEmailContent } from "@/lib/email-otp-rules";
import { isCustomTokenConfigured } from "@/lib/firebase-custom-token";
import { otpSecret } from "@/lib/email-otp-secret";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { clearOtpCode, countEmailSent, emailsSentToday, ensureOtpTables, saveOtpCode } from "@/lib/sql/otp-store";

export const runtime = "nodejs";

// Per server instance. The per-email and daily limits in the database are the ones that hold across instances.
const allowIp = createRateLimiter({ limit: 8, windowMs: 10 * 60_000 });

const UNAVAILABLE = "Email login is not available right now. Please continue with Google.";

/** Emails a 6-digit login code. Body: { email }. */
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
  if (!isBrevoConfigured() || !isCustomTokenConfigured() || !secret) {
    console.error("Email OTP is not configured: needs BREVO_API_KEY, BREVO_SENDER_EMAIL and the Firebase service account");
    return NextResponse.json({ error: UNAVAILABLE }, { status: 503 });
  }

  try {
    await ensureOtpTables();
    const now = new Date();
    if ((await emailsSentToday(now)) >= dailyOtpLimit(process.env.EMAIL_OTP_DAILY_LIMIT)) {
      return NextResponse.json({ error: "Too many login emails today. Please continue with Google." }, { status: 429 });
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
