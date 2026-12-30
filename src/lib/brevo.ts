// Sends transactional email through Brevo's API. Server only. The API key is read from BREVO_API_KEY and is
// only ever sent in the request header to Brevo, never logged or returned.
const BREVO_SEND_URL = "https://api.brevo.com/v3/smtp/email";

export function isBrevoConfigured(): boolean {
  return !!(process.env.BREVO_API_KEY?.trim() && process.env.BREVO_SENDER_EMAIL?.trim());
}

export async function sendBrevoEmail(to: string, mail: { subject: string; text: string; html: string }): Promise<void> {
  const apiKey = process.env.BREVO_API_KEY?.trim();
  const senderEmail = process.env.BREVO_SENDER_EMAIL?.trim();
  if (!apiKey || !senderEmail) throw new Error("Brevo is not configured (BREVO_API_KEY, BREVO_SENDER_EMAIL)");

  const res = await fetch(BREVO_SEND_URL, {
    method: "POST",
    headers: { "api-key": apiKey, "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify({
      sender: { email: senderEmail, name: process.env.BREVO_SENDER_NAME?.trim() || "SarkariResultsNow" },
      to: [{ email: to }],
      subject: mail.subject,
      textContent: mail.text,
      htmlContent: mail.html,
      tags: ["login-otp"],
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!res.ok) {
    // Brevo's error body says what is wrong (e.g. "unauthorized", sender not verified) and holds no secrets.
    const detail = (await res.text().catch(() => "")).slice(0, 300);
    throw new Error(`Brevo send failed (${res.status}): ${detail}`);
  }
}
