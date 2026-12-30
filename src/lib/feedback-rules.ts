// Rules for test feedback (the form shown after a test result, and the chat with the admin that follows).
// Pure functions, so unit tests can load this file directly.

export const FEEDBACK_MAX_LENGTH = 1000;
export const FEEDBACK_STATUSES = ["open", "replied", "closed"] as const;
export type FeedbackStatus = (typeof FEEDBACK_STATUSES)[number];

/** A star rating from 1 to 5. */
export function isRating(value: unknown): value is number {
  return typeof value === "number" && Number.isInteger(value) && value >= 1 && value <= 5;
}

/** Message text with outer spaces removed and runs of blank lines squeezed, or null when it is empty or too long. */
export function cleanMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text || text.length > FEEDBACK_MAX_LENGTH) return null;
  return text;
}

export function isFeedbackStatus(value: unknown): value is FeedbackStatus {
  return typeof value === "string" && (FEEDBACK_STATUSES as readonly string[]).includes(value);
}

/** Labels shown under the stars, in Hindi and English like the rest of the test pages. */
export const RATING_LABELS: Record<number, string> = {
  1: "Bahut kharab / Very poor",
  2: "Kharab / Poor",
  3: "Theek / Okay",
  4: "Achha / Good",
  5: "Bahut achha / Excellent",
};
