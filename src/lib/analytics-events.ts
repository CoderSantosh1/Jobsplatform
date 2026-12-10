// Google Analytics events for the mock tests, so GA can count how many visitors start and finish a test.
// Mark "quiz_start" and "quiz_submit" as key events in GA (Admin → Events) to see them as conversions.

type Gtag = (command: "event", name: string, params?: Record<string, string | number>) => void;

/** Sends a GA4 event when gtag is on the page (public pages only); does nothing otherwise and never throws. */
export function trackEvent(name: string, params: Record<string, string | number> = {}): void {
  if (typeof window === "undefined") return;
  const gtag = (window as unknown as { gtag?: Gtag }).gtag;
  if (typeof gtag !== "function") return;
  try {
    gtag("event", name, params);
  } catch {
    // Analytics must never break a test.
  }
}

type QuizLike = { _id?: unknown; title?: unknown; category?: unknown; subcategory?: unknown; questions?: unknown };

/** The event parameters that describe a quiz (ids and names only, nothing about the person). */
export function quizEventParams(quiz: QuizLike | null | undefined): Record<string, string | number> {
  if (!quiz) return {};
  const params: Record<string, string | number> = {};
  if (quiz._id) params.quiz_id = String(quiz._id);
  if (typeof quiz.title === "string") params.quiz_title = quiz.title.slice(0, 100);
  if (typeof quiz.category === "string") params.quiz_category = quiz.category.slice(0, 100);
  if (typeof quiz.subcategory === "string") params.quiz_exam = quiz.subcategory.slice(0, 100);
  if (Array.isArray(quiz.questions)) params.questions = quiz.questions.length;
  return params;
}
