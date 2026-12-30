import { NextResponse } from "next/server";
import { validateEmail, validateNewPassword } from "@/lib/auth-rules";
import { hashOtp, isOtpCodeFormat, normalizeEmail } from "@/lib/email-otp-rules";
import { otpSecret } from "@/lib/email-otp-secret";
import { createVerifiedPasswordAccount, isAccountAdminConfigured } from "@/lib/firebase-accounts";
import { clientIp, createRateLimiter } from "@/lib/rate-limit";
import { consumeOtpCode, ensureOtpTables } from "@/lib/sql/otp-store";

export const runtime = "nodejs";

const allowIp = createRateLimiter({ limit: 20, windowMs: 10 * 60_000 });

/**
 * Finishes an email sign up. Body: { name, email, password, code }. Checks the emailed code, then creates the
 * email/password account with the email marked verified. The browser then logs in with the same email and password,
 * so every later login is email + password with no code.
 */
export async function POST(request: Request) {
  if (!allowIp(clientIp(request.headers))) {
    return NextResponse.json({ error: "Too many attempts. Please wait a few minutes and try again." }, { status: 429 });
  }
  const body = (await request.json().catch(() => null)) as
    | { name?: unknown; email?: unknown; password?: unknown; code?: unknown }
    | null;
  const raw = typeof body?.email === "string" ? body.email : "";
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : "";
  const password = typeof body?.password === "string" ? body.password : "";
  const code = typeof body?.code === "string" ? body.code.replace(/\s+/g, "") : "";
  if (validateEmail(raw)) return NextResponse.json({ error: "Please enter a valid email address." }, { status: 400 });
  if (name.length < 2) return NextResponse.json({ error: "Please enter your name." }, { status: 400 });
  const passwordProblem = validateNewPassword(password);
  if (passwordProblem) return NextResponse.json({ error: passwordProblem }, { status: 400 });
  if (!isOtpCodeFormat(code)) return NextResponse.json({ error: "Please enter the 6-digit code from the email." }, { status: 400 });
  const email = normalizeEmail(raw);

  const secret = otpSecret();
  if (!secret || !isAccountAdminConfigured()) {
    return NextResponse.json({ error: "Email sign up is not available right now. Please continue with Google." }, { status: 503 });
  }

  try {
    await ensureOtpTables();
    if (!(await consumeOtpCode(email, hashOtp(email, code, secret), new Date()))) {
      return NextResponse.json({ error: "This code is wrong or has expired. Please check it or ask for a new code." }, { status: 401 });
    }
    const created = await createVerifiedPasswordAccount(email, password, name);
    if (!created.ok) {
      return NextResponse.json(
        { error: "An account with this email already exists. Please log in with your password or Google.", exists: true },
        { status: 409 },
      );
    }
    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("Email sign up error:", error);
    return NextResponse.json({ error: "Could not create the account. Please ask for a new code and try again." }, { status: 500 });
  }
}
