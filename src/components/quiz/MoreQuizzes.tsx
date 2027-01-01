"use client";

import { useEffect, useRef, useState } from "react";
import { QuizCard } from "./QuizCardItem";
import { MORE_STEP, unpackQuiz, type PackedQuiz } from "@/lib/quiz-card-data";

const BUTTON =
  "rounded-lg border border-amber-700 px-5 py-2.5 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-amber-700";

/** The tests after the first few. Their cards (and links) are added to the page only when the visitor asks for them. */
export function MoreQuizzes({ packed, gridClassName }: { packed: PackedQuiz[]; gridClassName: string }) {
  const [shown, setShown] = useState(0);
  const listRef = useRef<HTMLUListElement>(null);
  // Index of the first card added by the last click: keyboard focus moves there instead of being lost with the button.
  const focusAt = useRef<number | null>(null);

  useEffect(() => {
    if (focusAt.current === null) return;
    listRef.current?.children[focusAt.current]?.querySelector("a")?.focus({ preventScroll: true });
    focusAt.current = null;
  }, [shown]);

  const left = packed.length - shown;
  const reveal = (count: number) => {
    focusAt.current = shown;
    setShown(Math.min(packed.length, shown + count));
  };

  return (
    <>
      {shown > 0 && (
        <ul ref={listRef} className={`mt-4 ${gridClassName}`}>
          {packed.slice(0, shown).map((p) => (
            <QuizCard key={p[0]} quiz={unpackQuiz(p)} />
          ))}
        </ul>
      )}
      {left > 0 && (
        <div className="mt-5 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => reveal(MORE_STEP)} className={`${BUTTON} bg-amber-700 text-white hover:bg-amber-800`}>
            Show {Math.min(MORE_STEP, left)} more {left === 1 ? "test" : "tests"}
          </button>
          {left > MORE_STEP && (
            <button type="button" onClick={() => reveal(left)} className={`${BUTTON} bg-white text-amber-900 hover:bg-amber-50`}>
              Show all ({left} more)
            </button>
          )}
        </div>
      )}
    </>
  );
}
