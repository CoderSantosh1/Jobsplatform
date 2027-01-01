import Link from "@/components/AppLink";
import { QuizCardAction } from "./QuizClientBits";
import type { QuizSummary } from "@/lib/quizzes";
import { shortQuizTitle } from "@/lib/quiz-format";
import { quizPath } from "@/lib/slug";

/**
 * The three card icons (Lucide: list-checks, award, clock), drawn once per grid and reused with <use>. A page can list
 * hundreds of cards, and a full copy of each icon in every card made up a large part of the page's HTML.
 */
function IconSprite() {
  const stroke = { fill: "none", stroke: "currentColor", strokeWidth: 2, strokeLinecap: "round", strokeLinejoin: "round" } as const;
  return (
    <svg width="0" height="0" className="absolute" aria-hidden="true">
      <symbol id="qi-list" viewBox="0 0 24 24" {...stroke}>
        <path d="m3 17 2 2 4-4M3 7l2 2 4-4M13 6h8M13 12h8M13 18h8" />
      </symbol>
      <symbol id="qi-award" viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="8" r="6" />
        <path d="M15.477 12.89 17 22l-5-3-5 3 1.523-9.11" />
      </symbol>
      <symbol id="qi-clock" viewBox="0 0 24 24" {...stroke}>
        <circle cx="12" cy="12" r="10" />
        <path d="M12 6v6l4 2" />
      </symbol>
    </svg>
  );
}

function Stat({ icon, children }: { icon: "list" | "award" | "clock"; children: React.ReactNode }) {
  return (
    <span>
      <svg aria-hidden="true">
        <use href={`#qi-${icon}`} />
      </svg>
      {children}
    </span>
  );
}

/** Styles for every Stat inside the row, so they are written once per card instead of once per number. */
const STAT_ROW =
  "mt-3 flex flex-wrap gap-1.5 text-xs font-medium text-amber-900 [&>span]:inline-flex [&>span]:items-center [&>span]:gap-1 [&>span]:rounded-md [&>span]:bg-amber-50 [&>span]:px-2 [&>span]:py-1 [&_svg]:h-3.5 [&_svg]:w-3.5";

/** Compact quiz card: exam tag, short title, three key numbers and one clear action. */
function QuizCard({ quiz }: { quiz: QuizSummary }) {
  const href = quizPath(quiz);
  const tag = quiz.subcategory || quiz.category;
  return (
    <li className="group relative flex flex-col rounded-xl border border-amber-200 bg-white p-4 shadow-sm transition hover:border-amber-400 hover:shadow-md">
      {tag && (
        <span className="self-start rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">{tag}</span>
      )}
      <h3 className="mt-2 text-lg font-bold leading-snug text-gray-900">
        {/* The link covers the whole card; the full title stays available to screen readers and on hover. */}
        <Link href={href} title={quiz.title} className="after:absolute after:inset-0 after:rounded-xl focus:outline-none">
          <span className="sr-only">{quiz.title}</span>
          <span aria-hidden="true">{shortQuizTitle(quiz.title, quiz.subcategory)}</span>
        </Link>
      </h3>
      <div className={STAT_ROW}>
        <Stat icon="list">{`${quiz.questionCount} Qs`}</Stat>
        {quiz.totalMarks > 0 && <Stat icon="award">{`${quiz.totalMarks} Marks`}</Stat>}
        {quiz.timeLimit > 0 && <Stat icon="clock">{`${quiz.timeLimit} Min`}</Stat>}
      </div>
      {/* "Already taken · Best 14/20" and Start / Start again, for the signed-in visitor. */}
      <QuizCardAction quizId={quiz._id} />
    </li>
  );
}

export function QuizGrid({ quizzes }: { quizzes: QuizSummary[] }) {
  if (!quizzes.length) return <p className="text-center text-amber-800 py-10">New mock tests are coming soon.</p>;
  return (
    <>
      <IconSprite />
      <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {quizzes.map((q) => (
          <QuizCard key={q._id} quiz={q} />
        ))}
      </ul>
    </>
  );
}
