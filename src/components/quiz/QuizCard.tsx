import { IconSprite, QuizCard } from "./QuizCardItem";
import { MoreQuizzes } from "./MoreQuizzes";
import { LINKED_QUIZZES, packQuiz, type QuizCardData } from "@/lib/quiz-card-data";

/** Grid classes shared by the first cards and the "show more" cards, so both look the same. */
const GRID = "grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4";

/**
 * A grid of test cards. Only the first LINKED_QUIZZES cards are links in the HTML; the rest open with a button.
 * Quiz pages are noindex, yet they took about half of Google's crawl because exam pages linked to every test
 * (Search Console crawl stats, 1 Jan 2027), while job and result posts waited to be crawled.
 */
export function QuizGrid({ quizzes }: { quizzes: QuizCardData[] }) {
  if (!quizzes.length) return <p className="text-center text-amber-800 py-10">New mock tests are coming soon.</p>;
  const rest = quizzes.slice(LINKED_QUIZZES);
  return (
    <>
      <IconSprite />
      <ul className={GRID}>
        {quizzes.slice(0, LINKED_QUIZZES).map((q) => (
          <QuizCard key={q._id} quiz={q} />
        ))}
      </ul>
      {rest.length > 0 && <MoreQuizzes packed={rest.map(packQuiz)} gridClassName={GRID} />}
    </>
  );
}
