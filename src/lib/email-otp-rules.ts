// Email OTP login: limits, code creation and hashing. Pure functions (Node crypto only), so unit tests can load
// this file directly. Codes are never stored or logged in plain text; only an HMAC of email + code is saved.
import { createHash, createHmac, randomInt } from "node:crypto";

export const OTP_LENGTH = 6;
export const OTP_TTL_MS = 10 * 60_000; // a code works for 10 minutes
export const OTP_MAX_ATTEMPTS = 5; // wrong tries before the code stops working
export const OTP_RESEND_COOLDOWN_MS = 60_000; // one new code per email per minute
export const OTP_SENDS_PER_HOUR = 5; // codes per email per hour
export const OTP_DEFAULT_DAILY_LIMIT = 280; // Brevo's free plan sends 300 emails a day; keep a little spare

/** Lower-cased, trimmed email, so "A@x.com" and "a@x.com " are the same login. */
export function normalizeEmail(email: string): string {
  return email.trim().toLowerCase();
}

/** A random 6-digit code from a cryptographically secure source. */
export function generateOtpCode(): string {
  return String(randomInt(0, 10 ** OTP_LENGTH)).padStart(OTP_LENGTH, "0");
}

/** True for exactly six digits (spaces around it are ignored by the caller). */
export function isOtpCodeFormat(code: unknown): code is string {
  return typeof code === "string" && /^\d{6}$/.test(code);
}

/** The value stored in the database for this email and code. Without the secret it cannot be turned back into the code. */
export function hashOtp(email: string, code: string, secret: string): string {
  return createHmac("sha256", secret).update(`${normalizeEmail(email)}:${code}`).digest("hex");
}

/** Firebase uid for an email OTP account that has no Google or password account with the same email yet. */
export function emailOtpUid(email: string): string {
  return `email-otp:${createHash("sha256").update(normalizeEmail(email)).digest("hex").slice(0, 40)}`;
}

/** Daily email budget from EMAIL_OTP_DAILY_LIMIT, or the default when it is missing or not a positive number. */
export function dailyOtpLimit(value: string | undefined): number {
  const n = Number(value);
  return Number.isInteger(n) && n > 0 ? n : OTP_DEFAULT_DAILY_LIMIT;
}

/** Calendar day in UTC ("YYYY-MM-DD"), the key for the daily email count. */
export function utcDay(at: Date): string {
  return at.toISOString().slice(0, 10);
}

/** Seconds until another code can be sent, rounded up. 0 when one can be sent now. */
export function secondsUntilResend(lastSentAt: Date | null, now: Date): number {
  if (!lastSentAt) return 0;
  const wait = lastSentAt.getTime() + OTP_RESEND_COOLDOWN_MS - now.getTime();
  return wait > 0 ? Math.ceil(wait / 1000) : 0;
}

/** The email that carries the code: subject, plain text and simple HTML. */
export function otpEmailContent(code: string): { subject: string; text: string; html: string } {
  const minutes = OTP_TTL_MS / 60_000;
  return {
    subject: `${code} is your SarkariResultsNow login code`,
    text:
      `Your SarkariResultsNow login code is ${code}.\n\n` +
      `It works for ${minutes} minutes. If you did not try to log in, you can ignore this email.`,
    html:
      `<div style="font-family:Arial,sans-serif;font-size:16px;color:#222">` +
      `<p>Your SarkariResultsNow login code is:</p>` +
      `<p style="font-size:32px;font-weight:bold;letter-spacing:6px;margin:16px 0">${code}</p>` +
      `<p>It works for ${minutes} minutes. If you did not try to log in, you can ignore this email.</p>` +
      `</div>`,
  };
}
