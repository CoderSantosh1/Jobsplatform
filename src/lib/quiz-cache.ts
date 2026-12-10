// Cache for the quiz a test-taker loads (GET /api/quizzes/:id without admin rights).
//
// Every visitor who opens a mock test used to run Quiz.findById(...).populate("questions") on MongoDB. Questions
// change rarely, so the public copy (without correct answers) is kept in Next.js' data cache for 10 minutes and
// shared by all visitors and server instances. Admin edits and deletes clear it at once with invalidateQuizCache.
import { revalidateTag, unstable_cache } from "next/cache";
import connectDB from "@/lib/mongodb";
import Quiz from "@/lib/models/Quiz";
import { withoutAnswers } from "@/lib/quiz-public";

/** Seconds a cached public quiz is served before it is read from MongoDB again. */
export const PUBLIC_QUIZ_TTL = 600;

/** The cache tag of one quiz. */
export function quizCacheTag(id: string): string {
  return `quiz:${id}`;
}

/** The quiz as a test-taker sees it (no correct answers), or null when there is no quiz with this id. */
export function getPublicQuiz(id: string): Promise<Record<string, unknown> | null> {
  return unstable_cache(
    async () => {
      await connectDB();
      const quiz = await Quiz.findById(id).populate("questions");
      if (!quiz) return null;
      // Plain JSON, so the cached copy is exactly what the route used to send.
      return JSON.parse(JSON.stringify(withoutAnswers(quiz.toObject()))) as Record<string, unknown>;
    },
    ["public-quiz", id],
    { tags: [quizCacheTag(id)], revalidate: PUBLIC_QUIZ_TTL },
  )();
}

/** Drops the cached public copy of a quiz, so the next visitor gets the edited version (or a 404 after a delete). */
export function invalidateQuizCache(id: string): void {
  try {
    revalidateTag(quizCacheTag(id), { expire: 0 });
  } catch (error) {
    // Outside a request (scripts, tests) there is no cache to clear; the 10-minute expiry still applies.
    console.warn("quiz cache invalidation skipped", quizCacheTag(id), error);
  }
}
