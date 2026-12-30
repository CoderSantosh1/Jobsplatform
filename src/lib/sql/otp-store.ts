// Email OTP login codes, in TiDB. Server only.
//
// email_otps: one row per email. Holds only an HMAC of the current code, when it expires, wrong tries, and the
//             send counters used for the per-email limits. A code is cleared as soon as it is used.
// email_otp_daily: how many code emails went out each UTC day, so the site stays inside Brevo's daily quota.
// The tables are created on first use (CREATE TABLE IF NOT EXISTS), so no manual step is needed after deploy.
import {
  OTP_MAX_ATTEMPTS,
  OTP_RESEND_COOLDOWN_MS,
  OTP_SENDS_PER_HOUR,
  OTP_TTL_MS,
  secondsUntilResend,
  utcDay,
} from "@/lib/email-otp-rules";
import { num, run, selectOne, toDate } from "@/lib/sql/db";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS email_otps (
    email VARCHAR(320) PRIMARY KEY,
    code_hash CHAR(64),
    expires_at DATETIME(3),
    attempts INT NOT NULL DEFAULT 0,
    send_count INT NOT NULL DEFAULT 0,
    window_start DATETIME(3),
    last_sent_at DATETIME(3),
    created_at DATETIME(3),
    updated_at DATETIME(3)
  )`,
  `CREATE TABLE IF NOT EXISTS email_otp_daily (
    day CHAR(10) PRIMARY KEY,
    sent INT NOT NULL DEFAULT 0
  )`,
];

let ready: Promise<void> | null = null;

/** Creates the two tables once per server instance. Safe to run again: existing tables and rows are left alone. */
export function ensureOtpTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      for (const statement of SCHEMA) await run(statement);
    })().catch((error) => {
      ready = null; // try again on the next request
      throw error;
    });
  }
  return ready;
}

export async function emailsSentToday(now: Date): Promise<number> {
  const row = await selectOne<{ sent: unknown }>("SELECT sent FROM email_otp_daily WHERE day = ?", [utcDay(now)]);
  return num(row?.sent);
}

export async function countEmailSent(now: Date): Promise<void> {
  await run("INSERT INTO email_otp_daily (day, sent) VALUES (?, 1) ON DUPLICATE KEY UPDATE sent = sent + 1", [utcDay(now)]);
}

export type SaveCodeResult = { ok: true } | { ok: false; reason: "cooldown"; retryAfter: number } | { ok: false; reason: "hourly" };

/**
 * Stores a new code for this email if the per-email limits allow it: one code a minute, five an hour.
 * The check and the write are one UPDATE, so two requests at the same moment cannot both get through.
 */
export async function saveOtpCode(email: string, codeHash: string, now: Date): Promise<SaveCodeResult> {
  await run("INSERT IGNORE INTO email_otps (email, attempts, send_count, created_at, updated_at) VALUES (?, 0, 0, ?, ?)", [
    email,
    now,
    now,
  ]);
  const hourAgo = new Date(now.getTime() - 60 * 60_000);
  const cooldownEdge = new Date(now.getTime() - OTP_RESEND_COOLDOWN_MS);
  const expiresAt = new Date(now.getTime() + OTP_TTL_MS);
  // send_count is set before window_start, so it reads the old window_start whether SET runs in order or all at once.
  const changed = await run(
    `UPDATE email_otps
        SET code_hash = ?, expires_at = ?, attempts = 0, last_sent_at = ?, updated_at = ?,
            send_count = IF(window_start IS NULL OR window_start < ?, 1, send_count + 1),
            window_start = IF(window_start IS NULL OR window_start < ?, ?, window_start)
      WHERE email = ?
        AND (last_sent_at IS NULL OR last_sent_at <= ?)
        AND (window_start IS NULL OR window_start < ? OR send_count < ?)`,
    [codeHash, expiresAt, now, now, hourAgo, hourAgo, now, email, cooldownEdge, hourAgo, OTP_SENDS_PER_HOUR],
  );
  if (changed === 1) return { ok: true };

  const row = await selectOne<{ last_sent_at: unknown }>("SELECT last_sent_at FROM email_otps WHERE email = ?", [email]);
  const retryAfter = secondsUntilResend(toDate(row?.last_sent_at), now);
  return retryAfter > 0 ? { ok: false, reason: "cooldown", retryAfter } : { ok: false, reason: "hourly" };
}

/** Removes the current code, e.g. when its email could not be sent. */
export async function clearOtpCode(email: string, now: Date): Promise<void> {
  await run("UPDATE email_otps SET code_hash = NULL, expires_at = NULL, updated_at = ? WHERE email = ?", [now, email]);
}

/**
 * True if the code is right, not expired and not out of tries. A right code is used up in the same UPDATE, so it
 * works only once. A wrong one counts as a try; after five wrong tries the code is cleared.
 */
export async function consumeOtpCode(email: string, codeHash: string, now: Date): Promise<boolean> {
  const used = await run(
    `UPDATE email_otps SET code_hash = NULL, expires_at = NULL, attempts = 0, updated_at = ?
      WHERE email = ? AND code_hash = ? AND expires_at > ? AND attempts < ?`,
    [now, email, codeHash, now, OTP_MAX_ATTEMPTS],
  );
  if (used === 1) return true;
  // Columns read the old attempts value: they come before attempts is changed.
  await run(
    `UPDATE email_otps
        SET code_hash = IF(attempts + 1 >= ?, NULL, code_hash),
            expires_at = IF(attempts + 1 >= ?, NULL, expires_at),
            attempts = attempts + 1,
            updated_at = ?
      WHERE email = ? AND code_hash IS NOT NULL`,
    [OTP_MAX_ATTEMPTS, OTP_MAX_ATTEMPTS, now, email],
  );
  return false;
}

/**
 * The Firebase uid of an existing account with this email (Google or email/password), so an email OTP login opens
 * the same account and its test history. Verified emails first, then the most recently used account.
 */
export async function findUidForEmail(email: string): Promise<string | null> {
  const row = await selectOne<{ firebase_uid: string }>(
    `SELECT firebase_uid FROM auth_users WHERE LOWER(email) = ?
      ORDER BY email_verified DESC, last_login_at DESC LIMIT 1`,
    [email],
  );
  return row?.firebase_uid ?? null;
}
