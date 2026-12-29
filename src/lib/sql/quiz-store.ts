// Mock tests, their questions and the test categories, stored in TiDB. Server only.
//
// Every function returns the same JSON shape the MongoDB models used to (`_id`, camelCase fields, ISO dates), so
// pages, the admin panel and the apps keep working unchanged.
import { idTime, iso, isId, likeText, newId, num, placeholders, run, select, selectOne, transaction, type Executor } from "@/lib/sql/db";

export type QuestionDoc = {
  _id: string;
  quizId: string | null;
  text: string;
  options: string[];
  correctAnswer: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

export type QuizDoc = {
  _id: string;
  title: string;
  description: string;
  timeLimit: number | null;
  totalMarks: number | null;
  category: string | null;
  subcategory: string | null;
  status: "published" | "draft";
  questionCount: number;
  createdAt: string | null;
  updatedAt: string | null;
};

export type QuizWithQuestions = Omit<QuizDoc, "questionCount"> & { questions: QuestionDoc[]; attempts: string[] };

export type CategoryDoc = {
  _id: string;
  name: string;
  icon: string;
  subcategories: { _id: string; name: string; icon: string }[];
};

type QuizRow = {
  id: string;
  title: string | null;
  description: string | null;
  time_limit: number | null;
  total_marks: number | null;
  category: string | null;
  subcategory: string | null;
  status: string | null;
  question_count: number | null;
  created_at: string | null;
  updated_at: string | null;
};

type QuestionRow = {
  id: string;
  quiz_id: string | null;
  text: string | null;
  options: unknown;
  correct_answer: string | null;
  created_at: string | null;
  updated_at: string | null;
};

export const QUIZ_COLUMNS =
  "id, title, description, time_limit, total_marks, category, subcategory, status, question_count, created_at, updated_at";
const QUESTION_COLUMNS = "id, quiz_id, text, options, correct_answer, created_at, updated_at";

/** Questions a test shows: the ones in its list, in list order (rows with no position are not part of any test). */
const QUIZ_QUESTIONS_WHERE = "quiz_id = ? AND position IS NOT NULL";
const QUIZ_QUESTIONS_ORDER = "ORDER BY position, id";

function options(value: unknown): string[] {
  const list = typeof value === "string" ? safeJson(value) : value;
  return Array.isArray(list) ? list.map((o) => (o == null ? "" : String(o))) : [];
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    return null;
  }
}

export function toQuiz(r: QuizRow): QuizDoc {
  return {
    _id: r.id,
    title: r.title ?? "",
    description: r.description ?? "",
    timeLimit: r.time_limit,
    totalMarks: r.total_marks,
    category: r.category,
    subcategory: r.subcategory,
    status: r.status === "published" ? "published" : "draft",
    questionCount: num(r.question_count),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

export function toQuestion(r: QuestionRow): QuestionDoc {
  return {
    _id: r.id,
    quizId: r.quiz_id,
    text: r.text ?? "",
    options: options(r.options),
    correctAnswer: r.correct_answer,
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

function withQuestions(quiz: QuizDoc, questions: QuestionDoc[]): QuizWithQuestions {
  const { questionCount, ...rest } = quiz;
  return { ...rest, questions, attempts: [] };
}

// ---------------------------------------------------------------- reads

/** Filter for quiz lists. `words`: every word must appear, in this order, in the title or the subcategory. */
export type QuizFilter = {
  ids?: string[];
  category?: string;
  subcategory?: string;
  status?: "published" | "draft";
  words?: string;
  /** Case-insensitive text in the title or description (admin search). */
  q?: string;
};

export function quizWhere(f: QuizFilter): { sql: string; args: unknown[] } {
  const parts: string[] = [];
  const args: unknown[] = [];
  if (f.ids) {
    if (!f.ids.length) return { sql: "WHERE 1 = 0", args: [] };
    parts.push(`id IN (${placeholders(f.ids.length)})`);
    args.push(...f.ids);
  }
  if (f.category !== undefined) {
    parts.push("category = ?");
    args.push(f.category);
  }
  if (f.subcategory !== undefined) {
    parts.push("subcategory = ?");
    args.push(f.subcategory);
  }
  if (f.status) {
    parts.push("status = ?");
    args.push(f.status);
  }
  if (f.words?.trim()) {
    const pattern = f.words
      .trim()
      .toLowerCase()
      .split(/\s+/)
      .map((w) => w.replace(/[\\%_]/g, (c) => `\\${c}`))
      .join("%");
    parts.push("(LOWER(subcategory) LIKE ? OR LOWER(title) LIKE ?)");
    args.push(`%${pattern}%`, `%${pattern}%`);
  }
  if (f.q?.trim()) {
    const text = likeText(f.q.trim().toLowerCase());
    parts.push("(LOWER(title) LIKE ? OR LOWER(description) LIKE ?)");
    args.push(text, text);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", args };
}

/** Quizzes without their questions, newest first. */
export async function listQuizzes(filter: QuizFilter, opts: { limit?: number; offset?: number } = {}): Promise<QuizDoc[]> {
  const { sql, args } = quizWhere(filter);
  let query = `SELECT ${QUIZ_COLUMNS} FROM quizzes ${sql} ORDER BY created_at DESC, id DESC`;
  if (opts.limit) {
    query += " LIMIT ? OFFSET ?";
    args.push(Math.floor(opts.limit), Math.floor(opts.offset ?? 0));
  }
  return (await select<QuizRow>(query, args)).map(toQuiz);
}

export async function countQuizzes(filter: QuizFilter = {}): Promise<number> {
  const { sql, args } = quizWhere(filter);
  return num((await selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM quizzes ${sql}`, args))?.n);
}

/** One quiz without its questions, or null. */
export async function getQuiz(id: string): Promise<QuizDoc | null> {
  if (!isId(id)) return null;
  const row = await selectOne<QuizRow>(`SELECT ${QUIZ_COLUMNS} FROM quizzes WHERE id = ?`, [id]);
  return row ? toQuiz(row) : null;
}

export async function quizExists(id: string): Promise<boolean> {
  if (!isId(id)) return false;
  return (await selectOne(`SELECT 1 AS ok FROM quizzes WHERE id = ?`, [id])) !== null;
}

/** The questions a quiz shows, in order (with answers: callers decide what to send). */
export async function quizQuestions(quizId: string, limit?: number, ex?: Executor): Promise<QuestionDoc[]> {
  const args: unknown[] = [quizId];
  let query = `SELECT ${QUESTION_COLUMNS} FROM questions WHERE ${QUIZ_QUESTIONS_WHERE} ${QUIZ_QUESTIONS_ORDER}`;
  if (limit) {
    query += " LIMIT ?";
    args.push(Math.floor(limit));
  }
  return (await select<QuestionRow>(query, args, ex)).map(toQuestion);
}

/** A quiz with its questions (and answers), like `Quiz.findById(id).populate("questions")`, or null. */
export async function getQuizWithQuestions(id: string): Promise<QuizWithQuestions | null> {
  if (!isId(id)) return null;
  const [quiz, questions] = await Promise.all([getQuiz(id), quizQuestions(id)]);
  return quiz ? withQuestions(quiz, questions) : null;
}

/** Many quizzes with their questions, reading the questions 200 quizzes at a time. */
export async function attachQuestions(quizzes: QuizDoc[]): Promise<QuizWithQuestions[]> {
  const byQuiz = new Map<string, QuestionDoc[]>();
  const chunks: string[][] = [];
  for (let i = 0; i < quizzes.length; i += 200) chunks.push(quizzes.slice(i, i + 200).map((q) => q._id));
  for (let i = 0; i < chunks.length; i += 4) {
    const results = await Promise.all(
      chunks.slice(i, i + 4).map((ids) =>
        select<QuestionRow>(
          `SELECT ${QUESTION_COLUMNS} FROM questions WHERE quiz_id IN (${placeholders(ids.length)}) AND position IS NOT NULL ORDER BY quiz_id, position, id`,
          ids,
        ),
      ),
    );
    for (const row of results.flat()) {
      const list = byQuiz.get(row.quiz_id!) ?? [];
      list.push(toQuestion(row));
      byQuiz.set(row.quiz_id!, list);
    }
  }
  return quizzes.map((q) => withQuestions(q, byQuiz.get(q._id) ?? []));
}

/** Category + subcategory groups with quiz counts. */
export async function quizGroups(): Promise<
  { category: string | null; subcategory: string | null; tests: number; published: number; questions: number; latestId: string | null; last: string | null }[]
> {
  const rows = await select<Record<string, unknown>>(
    `SELECT category, subcategory, COUNT(*) AS tests, SUM(status = 'published') AS published, SUM(question_count) AS questions,
            MAX(id) AS latest_id, MAX(COALESCE(updated_at, created_at)) AS last
       FROM quizzes GROUP BY category, subcategory`,
  );
  return rows.map((r) => ({
    category: (r.category as string | null) ?? null,
    subcategory: (r.subcategory as string | null) ?? null,
    tests: num(r.tests),
    published: num(r.published),
    questions: num(r.questions),
    latestId: (r.latest_id as string | null) ?? null,
    last: iso(r.last),
  }));
}

/** Distinct non-empty categories used by quizzes, sorted. */
export async function quizCategoryNames(): Promise<string[]> {
  const rows = await select<{ category: string }>(
    "SELECT DISTINCT category FROM quizzes WHERE category IS NOT NULL AND category <> '' ORDER BY category",
  );
  return rows.map((r) => r.category);
}

/** The first `perQuiz` questions (by id) of each quiz, with answers. */
export async function firstQuestions(quizIds: string[], perQuiz: number): Promise<QuestionDoc[]> {
  const batches = await Promise.all(
    quizIds.filter(isId).map((id) =>
      select<QuestionRow>(`SELECT ${QUESTION_COLUMNS} FROM questions WHERE ${QUIZ_QUESTIONS_WHERE} ORDER BY id LIMIT ?`, [id, Math.floor(perQuiz)]),
    ),
  );
  return batches.flat().map(toQuestion);
}

/** Newest change to any quiz (or to the quizzes matching `filter`). */
export async function latestQuizChange(filter: QuizFilter = {}): Promise<string | null> {
  const { sql, args } = quizWhere(filter);
  const row = await selectOne<{ last: unknown }>(`SELECT MAX(COALESCE(updated_at, created_at)) AS last FROM quizzes ${sql}`, args);
  return iso(row?.last);
}

/** Quizzes created before `beforeId` (newest first), for the admin activity list. */
export async function quizzesCreatedBefore(beforeId: string, limit: number): Promise<QuizDoc[]> {
  return (await select<QuizRow>(`SELECT ${QUIZ_COLUMNS} FROM quizzes WHERE id < ? ORDER BY id DESC LIMIT ?`, [beforeId, Math.floor(limit)])).map(toQuiz);
}

/** Quizzes last changed before `before` (most recent first). */
export async function quizzesUpdatedBefore(before: Date, limit: number): Promise<QuizDoc[]> {
  return (
    await select<QuizRow>(`SELECT ${QUIZ_COLUMNS} FROM quizzes WHERE updated_at < ? ORDER BY updated_at DESC LIMIT ?`, [before, Math.floor(limit)])
  ).map(toQuiz);
}

/** Counts for the admin overview: total, per status, created per day (UTC) since `sinceId`. */
export async function quizStats(sinceId: string): Promise<{ total: number; statuses: Record<string, number>; daily: Record<string, number> }> {
  const [byStatus, byDay] = await Promise.all([
    select<{ status: string | null; n: unknown }>("SELECT status, COUNT(*) AS n FROM quizzes GROUP BY status"),
    // The first 8 hex digits of an id are its creation time in seconds.
    select<{ d: unknown; n: unknown }>("SELECT FLOOR(CONV(LEFT(id, 8), 16, 10) / 86400) AS d, COUNT(*) AS n FROM quizzes WHERE id >= ? GROUP BY d", [
      sinceId,
    ]),
  ]);
  const statuses = Object.fromEntries(byStatus.map((r) => [String(r.status ?? "none"), num(r.n)]));
  return {
    total: byStatus.reduce((n, r) => n + num(r.n), 0),
    statuses,
    daily: Object.fromEntries(byDay.map((r) => [new Date(num(r.d) * 86_400_000).toISOString().slice(0, 10), num(r.n)])),
  };
}

// ---------------------------------------------------------------- question bank (admin)

export async function countQuestions(where: { text?: string; category?: string } = {}): Promise<number> {
  const { sql, args } = questionWhere(where);
  return num((await selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM questions x ${sql}`, args))?.n);
}

function questionWhere(where: { text?: string; category?: string }): { sql: string; args: unknown[] } {
  const parts: string[] = [];
  const args: unknown[] = [];
  if (where.text) {
    parts.push("LOWER(x.text) LIKE ?");
    args.push(likeText(where.text.toLowerCase()));
  }
  if (where.category) {
    parts.push("x.quiz_id IN (SELECT id FROM quizzes WHERE category = ?)");
    args.push(where.category);
  }
  return { sql: parts.length ? `WHERE ${parts.join(" AND ")}` : "", args };
}

/** A page of questions, newest first, each with its quiz's title and category. */
export async function questionBankPage(where: { text?: string; category?: string }, offset: number, limit: number) {
  const { sql, args } = questionWhere(where);
  const rows = await select<QuestionRow & { quiz_title: string | null; quiz_category: string | null; quiz_subcategory: string | null }>(
    `SELECT x.id, x.quiz_id, x.text, x.options, x.correct_answer, x.created_at, x.updated_at,
            z.title AS quiz_title, z.category AS quiz_category, z.subcategory AS quiz_subcategory
       FROM questions x LEFT JOIN quizzes z ON z.id = x.quiz_id
       ${sql} ORDER BY x.id DESC LIMIT ? OFFSET ?`,
    [...args, Math.floor(limit), Math.floor(offset)],
  );
  return rows.map((r) => ({
    _id: r.id,
    text: r.text ?? "",
    options: options(r.options),
    correctAnswer: r.correct_answer,
    quiz: r.quiz_id && r.quiz_title !== null ? { _id: r.quiz_id, title: r.quiz_title, category: r.quiz_category, subcategory: r.quiz_subcategory } : undefined,
  }));
}

/** Question texts used more than once (case and outer spaces ignored), most used first. */
export async function duplicateQuestions(where: { text?: string; category?: string }, offset: number, limit: number) {
  const { sql, args } = questionWhere(where);
  const base = `FROM questions x ${sql ? `${sql} AND` : "WHERE"} x.text IS NOT NULL AND x.text <> ''
                GROUP BY LOWER(TRIM(x.text)) HAVING COUNT(*) > 1`;
  const [rows, total] = await Promise.all([
    select<{ text: string; uses: unknown; quiz_count: unknown }>(
      `SELECT MIN(x.text) AS text, COUNT(*) AS uses, COUNT(DISTINCT x.quiz_id) AS quiz_count ${base}
        ORDER BY uses DESC, LOWER(TRIM(MIN(x.text))) LIMIT ? OFFSET ?`,
      [...args, Math.floor(limit), Math.floor(offset)],
    ),
    selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM (SELECT 1 AS one ${base}) d`, args),
  ]);
  return { total: num(total?.n), rows: rows.map((r) => ({ text: r.text, uses: num(r.uses), quizCount: num(r.quiz_count) })) };
}

// ---------------------------------------------------------------- writes (admin)

export type QuizInput = {
  title?: unknown;
  description?: unknown;
  category?: unknown;
  subcategory?: unknown;
  timeLimit?: unknown;
  totalMarks?: unknown;
};

export type QuestionInput = { _id?: unknown; text?: unknown; options?: unknown; correctAnswer?: unknown };

const str = (v: unknown): string | null => (v == null ? null : String(v));
const int = (v: unknown): number | null => {
  if (v == null || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? Math.trunc(n) : null;
};
const optionList = (v: unknown): string => JSON.stringify(Array.isArray(v) ? v.map((o) => (o == null ? "" : String(o))) : []);

async function insertQuestions(tx: Executor, quizId: string, questions: QuestionInput[], firstPosition: number, now: Date): Promise<number> {
  const valid = questions.filter((q) => q && typeof q === "object");
  for (let i = 0; i < valid.length; i += 200) {
    const part = valid.slice(i, i + 200);
    await run(
      `INSERT INTO questions (id, quiz_id, position, text, options, correct_answer, created_at, updated_at) VALUES
       ${part.map(() => "(?, ?, ?, ?, ?, ?, ?, ?)").join(", ")}`,
      part.flatMap((q, j) => [newId(now), quizId, firstPosition + i + j, String(q.text ?? ""), optionList(q.options), str(q.correctAnswer), now, now]),
      tx,
    );
  }
  return valid.length;
}

async function refreshQuestionCount(tx: Executor, quizId: string): Promise<void> {
  await run(
    `UPDATE quizzes SET question_count = (SELECT COUNT(*) FROM questions WHERE ${QUIZ_QUESTIONS_WHERE}) WHERE id = ?`,
    [quizId, quizId],
    tx,
  );
}

/** Creates a quiz with its questions in one transaction. Returns it with its questions. */
export async function createQuiz(input: QuizInput & { status: "published" | "draft" }, questions: QuestionInput[]): Promise<QuizWithQuestions> {
  const now = new Date();
  const id = newId(now);
  await transaction(async (tx) => {
    await run(
      `INSERT INTO quizzes (id, title, description, time_limit, total_marks, category, subcategory, status, question_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      [id, String(input.title ?? ""), String(input.description ?? ""), int(input.timeLimit), int(input.totalMarks), str(input.category), str(input.subcategory), input.status, now, now],
      tx,
    );
    await insertQuestions(tx, id, Array.isArray(questions) ? questions : [], 0, now);
    await refreshQuestionCount(tx, id);
  });
  return (await getQuizWithQuestions(id))!;
}

/**
 * Updates a quiz's details and its questions (questions with an `_id` are edited, the rest are added at the end).
 * Questions missing from the list are kept, as before. Returns null when there is no such quiz.
 */
export async function updateQuiz(
  id: string,
  input: QuizInput & { status?: "published" | "draft" | null },
  questions: QuestionInput[],
): Promise<QuizWithQuestions | null> {
  if (!isId(id)) return null;
  const now = new Date();
  const found = await transaction(async (tx) => {
    // Like MongoDB's $set: a field the request leaves out keeps its saved value.
    const fields: [string, unknown, (v: unknown) => unknown][] = [
      ["title", input.title, (v) => String(v ?? "")],
      ["description", input.description, (v) => String(v ?? "")],
      ["category", input.category, str],
      ["subcategory", input.subcategory, str],
      ["time_limit", input.timeLimit, int],
      ["total_marks", input.totalMarks, int],
    ];
    const sets = ["updated_at = ?"];
    const args: unknown[] = [now];
    for (const [column, value, convert] of fields) {
      if (value === undefined) continue;
      sets.push(`${column} = ?`);
      args.push(convert(value));
    }
    if (input.status) {
      sets.push("status = ?");
      args.push(input.status);
    }
    const exists = await select(`SELECT id FROM quizzes WHERE id = ? FOR UPDATE`, [id], tx);
    if (!exists.length) return false;
    await run(`UPDATE quizzes SET ${sets.join(", ")} WHERE id = ?`, [...args, id], tx);

    const list = Array.isArray(questions) ? questions.filter((q) => q && typeof q === "object") : [];
    const added: QuestionInput[] = [];
    for (const q of list) {
      if (isId(q._id)) {
        await run(
          "UPDATE questions SET text = ?, options = ?, correct_answer = ?, updated_at = ? WHERE id = ? AND quiz_id = ?",
          [String(q.text ?? ""), optionList(q.options), str(q.correctAnswer), now, q._id, id],
          tx,
        );
      } else {
        added.push(q);
      }
    }
    if (added.length) {
      const last = await selectOne<{ p: unknown }>(`SELECT MAX(position) AS p FROM questions WHERE ${QUIZ_QUESTIONS_WHERE}`, [id], tx);
      const next = last?.p == null ? 0 : num(last.p) + 1;
      await insertQuestions(tx, id, added, next, now);
    }
    await refreshQuestionCount(tx, id);
    return true;
  });
  return found ? getQuizWithQuestions(id) : null;
}

/** Deletes a quiz with its questions and attempts. False when there is no such quiz. */
export async function deleteQuiz(id: string): Promise<boolean> {
  if (!isId(id)) return false;
  return transaction(async (tx) => {
    const deleted = await run("DELETE FROM quizzes WHERE id = ?", [id], tx);
    if (!deleted) return false;
    await run("DELETE FROM questions WHERE quiz_id = ?", [id], tx);
    await run("DELETE FROM quiz_attempts WHERE quiz_id = ?", [id], tx);
    return true;
  });
}

/** Sets the status of the quizzes matching `filter`. */
export async function setQuizStatus(filter: QuizFilter, status: "published" | "draft"): Promise<{ matched: number; modified: number }> {
  const { sql, args } = quizWhere(filter);
  if (!sql) throw new Error("A bulk status change needs a filter");
  const matched = await countQuizzes(filter);
  const modified = await run(`UPDATE quizzes SET status = ?, updated_at = ? ${sql} AND status <> ?`, [status, new Date(), ...args, status]);
  return { matched, modified };
}

/** Moves quizzes to another category / subcategory. Returns how many changed. */
export async function moveQuizzes(ids: string[], category: string, subcategory: string, ex?: Executor): Promise<number> {
  const valid = ids.filter(isId);
  if (!valid.length) return 0;
  return run(
    `UPDATE quizzes SET category = ?, subcategory = ?, updated_at = ? WHERE id IN (${placeholders(valid.length)})`,
    [category, subcategory, new Date(), ...valid],
    ex,
  );
}

// ---------------------------------------------------------------- categories

type CategoryRow = { id: string; name: string; icon: string | null };
type SubRow = { id: string; category_id: string; position: number; name: string; icon: string | null };

export async function listCategories(ex?: Executor): Promise<CategoryDoc[]> {
  const [cats, subs] = await Promise.all([
    select<CategoryRow>("SELECT id, name, icon FROM quiz_categories ORDER BY id", [], ex),
    select<SubRow>("SELECT id, category_id, position, name, icon FROM quiz_subcategories ORDER BY category_id, position, id", [], ex),
  ]);
  const byCat = new Map<string, CategoryDoc["subcategories"]>();
  for (const s of subs) {
    const list = byCat.get(s.category_id) ?? [];
    list.push({ _id: s.id, name: s.name, icon: s.icon ?? "" });
    byCat.set(s.category_id, list);
  }
  return cats.map((c) => ({ _id: c.id, name: c.name, icon: c.icon ?? "", subcategories: byCat.get(c.id) ?? [] }));
}

export async function getCategory(name: string, ex?: Executor): Promise<CategoryDoc | null> {
  const cat = await selectOne<CategoryRow>("SELECT id, name, icon FROM quiz_categories WHERE name = ?", [name], ex);
  if (!cat) return null;
  const subs = await select<SubRow>("SELECT id, category_id, position, name, icon FROM quiz_subcategories WHERE category_id = ? ORDER BY position, id", [cat.id], ex);
  return { _id: cat.id, name: cat.name, icon: cat.icon ?? "", subcategories: subs.map((s) => ({ _id: s.id, name: s.name, icon: s.icon ?? "" })) };
}

export async function createCategory(name: string, icon: string, sub?: { name: string; icon: string }): Promise<CategoryDoc> {
  const id = newId();
  await transaction(async (tx) => {
    await run("INSERT INTO quiz_categories (id, name, icon) VALUES (?, ?, ?)", [id, name, icon], tx);
    if (sub) await run("INSERT INTO quiz_subcategories (id, category_id, position, name, icon) VALUES (?, ?, 0, ?, ?)", [newId(), id, sub.name, sub.icon], tx);
  });
  return (await getCategory(name))!;
}

/** Adds a subcategory unless one with that name exists. */
export async function addSubcategory(category: CategoryDoc, sub: { name: string; icon: string }): Promise<CategoryDoc> {
  if (!category.subcategories.some((s) => s.name === sub.name)) {
    const last = await selectOne<{ p: unknown }>("SELECT MAX(position) AS p FROM quiz_subcategories WHERE category_id = ?", [category._id]);
    await run("INSERT INTO quiz_subcategories (id, category_id, position, name, icon) VALUES (?, ?, ?, ?, ?)", [
      newId(),
      category._id,
      last?.p == null ? 0 : num(last.p) + 1,
      sub.name,
      sub.icon,
    ]);
  }
  return (await getCategory(category.name))!;
}

/** Renames a category and/or changes its icon. Null when there is no such category. */
export async function updateCategory(oldName: string, newName: string, icon?: string): Promise<CategoryDoc | null> {
  if (!(await getCategory(oldName))) return null;
  await run(
    `UPDATE quiz_categories SET name = ?${icon !== undefined ? ", icon = ?" : ""} WHERE name = ?`,
    icon !== undefined ? [newName, icon, oldName] : [newName, oldName],
  );
  return getCategory(newName);
}

/** Renames a subcategory and/or changes its icon. */
export async function updateSubcategory(category: CategoryDoc, oldSub: string, newSub: string, icon?: string): Promise<CategoryDoc | null> {
  const sub = category.subcategories.find((s) => s.name === oldSub);
  if (!sub) return null;
  await run(`UPDATE quiz_subcategories SET name = ?${icon !== undefined ? ", icon = ?" : ""} WHERE id = ?`, icon !== undefined ? [newSub, icon, sub._id] : [newSub, sub._id]);
  return getCategory(category.name);
}

export async function deleteCategory(name: string): Promise<void> {
  await transaction(async (tx) => {
    const cat = await selectOne<{ id: string }>("SELECT id FROM quiz_categories WHERE name = ?", [name], tx);
    if (!cat) return;
    await run("DELETE FROM quiz_subcategories WHERE category_id = ?", [cat.id], tx);
    await run("DELETE FROM quiz_categories WHERE id = ?", [cat.id], tx);
  });
}

export async function deleteSubcategory(category: CategoryDoc, subName: string): Promise<CategoryDoc> {
  await run("DELETE FROM quiz_subcategories WHERE category_id = ? AND name = ?", [category._id, subName]);
  return (await getCategory(category.name))!;
}

/** When a quiz was created (from its id). */
export function quizCreatedAt(quiz: { _id: string; createdAt?: string | null }): string {
  return quiz.createdAt ?? idTime(quiz._id).toISOString();
}
