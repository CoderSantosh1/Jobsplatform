// What a test card needs, and a compact form of it for the "show more" list. Pure functions, so unit tests can load
// this file directly.

export type QuizCardData = {
  _id: string;
  title: string;
  category: string;
  subcategory: string;
  questionCount: number;
  totalMarks: number;
  timeLimit: number;
};

/** Cards that are real links in the page's HTML. */
export const LINKED_QUIZZES = 12;
/** Cards added by one click on "Show more tests". */
export const MORE_STEP = 24;

/** [id, title, tag, questions, marks, minutes]. Holds no URL, so crawlers find no quiz address in the page data. */
export type PackedQuiz = [string, string, string, number, number, number];

export function packQuiz(q: QuizCardData): PackedQuiz {
  return [String(q._id), q.title, q.subcategory || q.category, q.questionCount, q.totalMarks, q.timeLimit];
}

/** The tag goes into subcategory: the card shows "subcategory || category" and trims the same name off the title. */
export function unpackQuiz([_id, title, tag, questionCount, totalMarks, timeLimit]: PackedQuiz): QuizCardData {
  return { _id, title, category: "", subcategory: tag, questionCount, totalMarks, timeLimit };
}
