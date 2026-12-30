// Test feedback and the chat between a student and the admin, in TiDB. Server only.
//
// test_feedback: one row per submitted test attempt (rating, status, who has unread messages).
// test_feedback_messages: the conversation, starting with the student's first comment.
// The tables are created on first use (CREATE TABLE IF NOT EXISTS), so no manual step is needed after deploy.
import { iso, isDuplicateKey, likeText, newId, num, run, select, selectOne, transaction } from "@/lib/sql/db";
import type { FeedbackStatus } from "@/lib/feedback-rules";

export type FeedbackUserType = "account" | "mobile";

export type FeedbackMessage = { _id: string; sender: "user" | "admin"; body: string; createdAt: string | null };

export type FeedbackDoc = {
  _id: string;
  attemptId: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userType: FeedbackUserType;
  userName: string;
  rating: number;
  status: FeedbackStatus;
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
    status: (r.status as FeedbackStatus) || "open",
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

export async function feedbackMessages(feedbackId: string): Promise<FeedbackMessage[]> {
  await ensureFeedbackTables();
  const rows = await select<{ id: string; sender: string; body: string; created_at: string | null }>(
    "SELECT id, sender, body, created_at FROM test_feedback_messages WHERE feedback_id = ? ORDER BY created_at ASC, id ASC LIMIT 500",
    [feedbackId],
  );
  return rows.map((r) => ({ _id: r.id, sender: r.sender === "admin" ? "admin" : "user", body: r.body, createdAt: iso(r.created_at) }));
}

/** Saves a new feedback with the student's first comment. Throws `code: 11000` when this attempt already has one. */
export async function createFeedback(f: {
  attemptId: string;
  quizId: string;
  quizTitle: string;
  userId: string;
  userType: FeedbackUserType;
  userName: string;
  rating: number;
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
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?, ?, ?, 'user', 0, 1, ?, ?)`,
        [id, f.attemptId, f.quizId, f.quizTitle.slice(0, 500), f.userId, f.userType, f.userName.slice(0, 255), f.rating, f.score, f.total, preview(f.message), now, now],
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

/**
 * Adds a chat message. A student's message reopens the conversation and is unread for the admin;
 * an admin's message marks it replied and is unread for the student.
 */
export async function addFeedbackMessage(feedbackId: string, sender: "user" | "admin", body: string, adminEmail?: string): Promise<FeedbackMessage> {
  await ensureFeedbackTables();
  const now = new Date();
  const id = newId(now);
  await transaction(async (tx) => {
    await run(
      "INSERT INTO test_feedback_messages (id, feedback_id, sender, admin_email, body, created_at) VALUES (?, ?, ?, ?, ?, ?)",
      [id, feedbackId, sender, sender === "admin" ? adminEmail ?? null : null, body, now],
      tx,
    );
    await run(
      sender === "admin"
        ? "UPDATE test_feedback SET status = 'replied', last_message = ?, last_from = 'admin', user_unread = user_unread + 1, admin_unread = 0, updated_at = ? WHERE id = ?"
        : "UPDATE test_feedback SET status = 'open', last_message = ?, last_from = 'user', admin_unread = admin_unread + 1, user_unread = 0, updated_at = ? WHERE id = ?",
      [preview(body), now, feedbackId],
      tx,
    );
  });
  return { _id: id, sender, body, createdAt: now.toISOString() };
}

/** Marks the conversation read by one side. */
export async function markFeedbackRead(feedbackId: string, by: "user" | "admin"): Promise<void> {
  await ensureFeedbackTables();
  await run(by === "admin" ? "UPDATE test_feedback SET admin_unread = 0 WHERE id = ? AND admin_unread <> 0" : "UPDATE test_feedback SET user_unread = 0 WHERE id = ? AND user_unread <> 0", [feedbackId]);
}

export async function setFeedbackStatus(feedbackId: string, status: FeedbackStatus): Promise<void> {
  await ensureFeedbackTables();
  await run("UPDATE test_feedback SET status = ?, updated_at = ? WHERE id = ?", [status, new Date(), feedbackId]);
}

/** One student's feedback, newest activity first. */
export async function userFeedback(userId: string, limit = 100): Promise<FeedbackDoc[]> {
  await ensureFeedbackTables();
  const rows = await select<FeedbackRow>(`SELECT ${COLUMNS} FROM test_feedback WHERE user_id = ? ORDER BY updated_at DESC, id DESC LIMIT ?`, [userId, Math.floor(limit)]);
  return rows.map(toDoc);
}

/** Admin inbox: filter by status ("unread" = waiting for an admin reply) and search, newest activity first. */
export async function listFeedback(opts: { filter: string; q: string; offset: number; limit: number }): Promise<{
  items: FeedbackDoc[];
  total: number;
  counts: { all: number; unread: number; open: number; replied: number; closed: number };
  averageRating: number;
}> {
  await ensureFeedbackTables();
  const where: string[] = [];
  const args: unknown[] = [];
  if (opts.filter === "unread") where.push("admin_unread > 0");
  else if (opts.filter === "open" || opts.filter === "replied" || opts.filter === "closed") {
    where.push("status = ?");
    args.push(opts.filter);
  } else if (/^[1-5]$/.test(opts.filter)) {
    where.push("rating = ?");
    args.push(Number(opts.filter));
  }
  const q = opts.q.trim();
  if (q) {
    const like = likeText(q);
    where.push("(quiz_title LIKE ? OR user_name LIKE ? OR user_id LIKE ? OR last_message LIKE ?)");
    args.push(like, like, like, like);
  }
  const clause = where.length ? `WHERE ${where.join(" AND ")}` : "";
  const [rows, total, stats] = await Promise.all([
    select<FeedbackRow>(`SELECT ${COLUMNS} FROM test_feedback ${clause} ORDER BY admin_unread > 0 DESC, updated_at DESC, id DESC LIMIT ? OFFSET ?`, [
      ...args,
      Math.floor(opts.limit),
      Math.floor(opts.offset),
    ]),
    selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM test_feedback ${clause}`, args),
    selectOne<{ total: unknown; unread: unknown; open: unknown; replied: unknown; closed: unknown; avg_rating: unknown }>(
      `SELECT COUNT(*) AS total, SUM(admin_unread > 0) AS unread, SUM(status = 'open') AS open, SUM(status = 'replied') AS replied,
              SUM(status = 'closed') AS closed, AVG(rating) AS avg_rating FROM test_feedback`,
    ),
  ]);
  return {
    items: rows.map(toDoc),
    total: num(total?.n),
    counts: { all: num(stats?.total), unread: num(stats?.unread), open: num(stats?.open), replied: num(stats?.replied), closed: num(stats?.closed) },
    averageRating: Math.round(num(stats?.avg_rating) * 10) / 10,
  };
}
