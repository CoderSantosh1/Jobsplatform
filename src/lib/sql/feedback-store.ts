// Test feedback in TiDB. Server only.
//
// test_feedback: one row per submitted test attempt. rating is 0 for feedback sent without stars (the form no
// longer asks for them; older rows keep their 1-5 rating). status and the unread columns are left from the old chat.
// test_feedback_messages: the student's message (older rows may also hold admin replies from the old chat).
// The tables are created on first use (CREATE TABLE IF NOT EXISTS), so no manual step is needed after deploy.
import { iso, isDuplicateKey, likeText, newId, num, run, select, selectOne, transaction } from "@/lib/sql/db";

export type FeedbackUserType = "account" | "mobile";

export type FeedbackDoc = {
  _id: string;
  attemptId: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userType: FeedbackUserType;
  userName: string;
  rating: number;
  status: string;
  score: number | null;
  total: number | null;
  lastMessage: string;
  lastFrom: "user" | "admin";
  userUnread: number;
  adminUnread: number;
  createdAt: string | null;
  updatedAt: string | null;
};

type FeedbackRow = {
  id: string;
  attempt_id: string;
  quiz_id: string;
  quiz_title: string | null;
  user_id: string;
  user_type: string;
  user_name: string | null;
  rating: unknown;
  status: string;
  score: unknown;
  total: unknown;
  last_message: string | null;
  last_from: string;
  user_unread: unknown;
  admin_unread: unknown;
  created_at: string | null;
  updated_at: string | null;
};

const COLUMNS =
  "id, attempt_id, quiz_id, quiz_title, user_id, user_type, user_name, rating, status, score, total, last_message, last_from, user_unread, admin_unread, created_at, updated_at";

const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS test_feedback (
    id CHAR(24) PRIMARY KEY,
    attempt_id CHAR(24) NOT NULL,
    quiz_id CHAR(24) NOT NULL,
    quiz_title VARCHAR(500),
    user_id VARCHAR(191) NOT NULL,
    user_type VARCHAR(20) NOT NULL,
    user_name VARCHAR(255),
    rating TINYINT NOT NULL,
    status VARCHAR(20) NOT NULL DEFAULT 'open',
    score DOUBLE,
    total INT,
    last_message VARCHAR(300),
    last_from VARCHAR(10) NOT NULL DEFAULT 'user',
    user_unread INT NOT NULL DEFAULT 0,
    admin_unread INT NOT NULL DEFAULT 0,
    created_at DATETIME(3),
    updated_at DATETIME(3),
    UNIQUE KEY uq_feedback_attempt (attempt_id),
    KEY idx_feedback_user (user_id, updated_at),
    KEY idx_feedback_status (status, updated_at),
    KEY idx_feedback_updated (updated_at)
  )`,
  `CREATE TABLE IF NOT EXISTS test_feedback_messages (
    id CHAR(24) PRIMARY KEY,
    feedback_id CHAR(24) NOT NULL,
    sender VARCHAR(10) NOT NULL,
    admin_email VARCHAR(320),
    body TEXT NOT NULL,
    created_at DATETIME(3),
    KEY idx_fbmsg_feedback (feedback_id, created_at)
  )`,
];

let ready: Promise<void> | null = null;

/** Creates the two tables once per server instance. Safe to run again: existing tables and rows are left alone. */
export function ensureFeedbackTables(): Promise<void> {
  if (!ready) {
    ready = (async () => {
      for (const statement of SCHEMA) await run(statement);
    })().catch((error) => {
      ready = null; // try again on the next request
      throw error;
    });
  }
  return ready;
}

function preview(text: string): string {
  const flat = text.replace(/\s+/g, " ").trim();
  return flat.length > 280 ? `${flat.slice(0, 279)}…` : flat;
}

function toDoc(r: FeedbackRow): FeedbackDoc {
  return {
    _id: r.id,
    attemptId: r.attempt_id,
    quizId: r.quiz_id,
    quizTitle: r.quiz_title ?? "",
    userId: r.user_id,
    userType: r.user_type === "mobile" ? "mobile" : "account",
    userName: r.user_name ?? "",
    rating: num(r.rating),
    status: r.status || "open",
    score: r.score == null ? null : num(r.score),
    total: r.total == null ? null : num(r.total),
    lastMessage: r.last_message ?? "",
    lastFrom: r.last_from === "admin" ? "admin" : "user",
    userUnread: num(r.user_unread),
    adminUnread: num(r.admin_unread),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

export async function findFeedback(id: string): Promise<FeedbackDoc | null> {
  await ensureFeedbackTables();
  const row = await selectOne<FeedbackRow>(`SELECT ${COLUMNS} FROM test_feedback WHERE id = ?`, [id]);
  return row ? toDoc(row) : null;
}

export async function findFeedbackByAttempt(attemptId: string): Promise<FeedbackDoc | null> {
  await ensureFeedbackTables();
  const row = await selectOne<FeedbackRow>(`SELECT ${COLUMNS} FROM test_feedback WHERE attempt_id = ?`, [attemptId]);
  return row ? toDoc(row) : null;
}

/** Saves a new feedback with the student's first comment. Throws `code: 11000` when this attempt already has one. */
export async function createFeedback(f: {
  attemptId: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userType: FeedbackUserType;
  userName: string;
  score: number | null;
  total: number | null;
  message: string;
}): Promise<FeedbackDoc> {
  await ensureFeedbackTables();
  const now = new Date();
  const id = newId(now);
  try {
    await transaction(async (tx) => {
      await run(
        `INSERT INTO test_feedback (id, attempt_id, quiz_id, quiz_title, user_id, user_type, user_name, rating, status, score, total,
                                    last_message, last_from, user_unread, admin_unread, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'open', ?, ?, ?, 'user', 0, 1, ?, ?)`,
        [id, f.attemptId, f.quizId, f.quizTitle.slice(0, 500), f.userId, f.userType, f.userName.slice(0, 255), f.score, f.total, preview(f.message), now, now],
        tx,
      );
      await run(
        "INSERT INTO test_feedback_messages (id, feedback_id, sender, admin_email, body, created_at) VALUES (?, ?, 'user', NULL, ?, ?)",
        [newId(now), id, f.message, now],
        tx,
      );
    });
  } catch (error) {
    if (isDuplicateKey(error)) {
      throw Object.assign(new Error("Feedback already sent for this test"), { code: 11000 });
    }
    throw error;
  }
  return (await findFeedback(id))!;
}

export type FeedbackListItem = FeedbackDoc & { message: string };

/** Admin list: every feedback with the student's full message, newest first, with an optional search. */
export async function listFeedback(opts: { q: string; offset: number; limit: number }): Promise<{
  items: FeedbackListItem[];
  total: number;
  all: number;
}> {
  await ensureFeedbackTables();
  const where: string[] = [];
  const args: unknown[] = [];
  const q = opts.q.trim();
  if (q) {
    const like = likeText(q);
    where.push("(f.quiz_title LIKE ? OR f.user_name LIKE ? OR f.user_id LIKE ? OR f.last_message LIKE ?)");
    args.push(like, like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const cols = COLUMNS.split(", ").map((c) => `f.${c}`).join(", ");
  const [rows, total, all] = await Promise.all([
    select<FeedbackRow & { message: string | null }>(
      `SELECT ${cols},
              (SELECT m.body FROM test_feedback_messages m WHERE m.feedback_id = f.id AND m.sender = 'user'
                ORDER BY m.created_at ASC, m.id ASC LIMIT 1) AS message
         FROM test_feedback f ${clause} ORDER BY f.created_at DESC, f.id DESC LIMIT ? OFFSET ?`,
      [...args, Math.floor(opts.limit), Math.floor(opts.offset)],
    ),
    selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM test_feedback f ${clause}`, args),
    selectOne<{ n: unknown }>("SELECT COUNT(*) AS n FROM test_feedback"),
  ]);
  return {
    items: rows.map((r) => {
      const doc = toDoc(r);
      return { ...doc, message: r.message ?? doc.lastMessage };
    }),
    total: num(total?.n),
    all: num(all?.n),
  };
}
