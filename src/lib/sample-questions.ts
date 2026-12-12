// Sample questions with answers for a test-series exam page: the page's own questions, shown in the HTML so
// readers (and search engines) can see what the tests contain. Pure logic only, so it can be unit tested.

export type QuestionRow = { _id: unknown; quizId: unknown; text?: string; options?: string[]; correctAnswer?: unknown };
export type SampleQuestion = { _id: string; text: string; options: string[]; answer: number };

/** How many answered sample questions a test-series exam page shows. */
export const SAMPLE_QUESTION_COUNT = 10;

const normal = (s: string) => s.toLowerCase().replace(/\s+/g, " ").trim();

/**
 * Picks up to `count` questions, taking one from each test in turn (in the order of `quizOrder`) so the sample
 * spans several tests. Skips questions without text, with fewer than two options, with an answer that is not a
 * valid option index, or with the same text as one already picked.
 */
export function pickSampleQuestions(rows: QuestionRow[], quizOrder: string[], count = SAMPLE_QUESTION_COUNT): SampleQuestion[] {
  const byQuiz = new Map<string, QuestionRow[]>(quizOrder.map((id) => [id, []]));
  for (const r of rows) byQuiz.get(String(r.quizId))?.push(r);

  const out: SampleQuestion[] = [];
  const seen = new Set<string>();
  const queues = [...byQuiz.values()];
  let progress = true;
  while (out.length < count && progress) {
    progress = false;
    for (const queue of queues) {
      if (out.length >= count) break;
      while (queue.length) {
        const r = queue.shift()!;
        const text = String(r.text ?? "").trim();
        const options = (r.options ?? []).map((o) => String(o ?? "").trim());
        const raw = String(r.correctAnswer ?? "").trim();
        const answer = raw === "" ? NaN : Number(raw);
        const valid =
          text && options.length >= 2 && options.every(Boolean) && Number.isInteger(answer) && answer >= 0 && answer < options.length;
        if (!valid || seen.has(normal(text))) continue;
        seen.add(normal(text));
        out.push({ _id: String(r._id), text, options, answer });
        progress = true;
        break;
      }
    }
  }
  return out;
}
