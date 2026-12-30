// Rules for test feedback (the message form shown at the end of a test result).
// Pure functions, so unit tests can load this file directly.

export const FEEDBACK_MAX_LENGTH = 1000;

/** Message text with outer spaces removed and runs of blank lines squeezed, or null when it is empty or too long. */
export function cleanMessage(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const text = value.replace(/\r\n?/g, "\n").replace(/\n{3,}/g, "\n\n").trim();
  if (!text || text.length > FEEDBACK_MAX_LENGTH) return null;
  return text;
}
