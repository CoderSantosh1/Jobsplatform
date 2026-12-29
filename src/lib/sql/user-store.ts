// Student accounts, test attempts, push subscriptions and stored admin records, in TiDB. Server only.
// Returns the same JSON shapes the MongoDB models did (`_id`, camelCase fields, ISO dates).
import { iso, isDuplicateKey, isId, likeText, newId, num, placeholders, run, select, selectOne, type Executor } from "@/lib/sql/db";

// ---------------------------------------------------------------- Google / email accounts

export type AuthUserDoc = {
  _id: string;
  firebaseUid: string;
  name: string;
  email?: string;
  provider?: string;
  emailVerified: boolean;
  lastLoginAt: string | null;
  createdAt: string | null;
  updatedAt: string | null;
};

type AuthUserRow = {
  id: string;
  firebase_uid: string;
  email: string | null;
  name: string | null;
  provider: string | null;
  email_verified: number | null;
  last_login_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

const AUTH_COLUMNS = "id, firebase_uid, email, name, provider, email_verified, last_login_at, created_at, updated_at";

function toAuthUser(r: AuthUserRow): AuthUserDoc {
  return {
    _id: r.id,
    firebaseUid: r.firebase_uid,
    name: r.name ?? "",
    ...(r.email != null && { email: r.email }),
    ...(r.provider != null && { provider: r.provider }),
    emailVerified: !!r.email_verified,
    lastLoginAt: iso(r.last_login_at),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
}

export async function findAuthUserByUid(uid: string): Promise<AuthUserDoc | null> {
  const row = await selectOne<AuthUserRow>(`SELECT ${AUTH_COLUMNS} FROM auth_users WHERE firebase_uid = ?`, [uid]);
  return row ? toAuthUser(row) : null;
}

export async function findAuthUser(id: string): Promise<AuthUserDoc | null> {
  if (!isId(id)) return null;
  const row = await selectOne<AuthUserRow>(`SELECT ${AUTH_COLUMNS} FROM auth_users WHERE id = ?`, [id]);
  return row ? toAuthUser(row) : null;
}

/**
 * Finds or creates the account for a Firebase user: login details are always updated, the name only on creation.
 * The unique firebase_uid means one record per account, even when two first logins arrive at once.
 */
export async function upsertAuthUserRow(
  uid: string,
  set: { email?: string | null; emailVerified: boolean; provider?: string | null },
  nameOnCreate: string,
): Promise<AuthUserDoc> {
  const now = new Date();
  try {
    await run(
      `INSERT INTO auth_users (id, firebase_uid, email, name, provider, email_verified, last_login_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE email = VALUES(email), provider = VALUES(provider), email_verified = VALUES(email_verified),
                               last_login_at = VALUES(last_login_at), updated_at = VALUES(updated_at)`,
      [newId(now), uid, set.email ?? null, nameOnCreate, set.provider ?? null, set.emailVerified ? 1 : 0, now, now, now],
    );
  } catch (error) {
    if (!isDuplicateKey(error)) throw error;
  }
  const user = await findAuthUserByUid(uid);
  if (!user) throw new Error("Could not save the account");
  return user;
}

// ---------------------------------------------------------------- mobile accounts (older)

export type MobileUserDoc = { _id: string; name: string; mobile: string; createdAt: string | null };

type MobileRow = { id: string; name: string | null; mobile: string | null; created_at: string | null };

function toMobileUser(r: MobileRow): MobileUserDoc {
  return { _id: r.id, name: r.name ?? "", mobile: r.mobile ?? "", createdAt: iso(r.created_at) };
}

export async function findMobileUserByNumber(mobile: string): Promise<MobileUserDoc | null> {
  const row = await selectOne<MobileRow>("SELECT id, name, mobile, created_at FROM mobile_users WHERE mobile = ?", [mobile]);
  return row ? toMobileUser(row) : null;
}

export async function findMobileUser(id: string): Promise<MobileUserDoc | null> {
  if (!isId(id)) return null;
  const row = await selectOne<MobileRow>("SELECT id, name, mobile, created_at FROM mobile_users WHERE id = ?", [id]);
  return row ? toMobileUser(row) : null;
}

/** Creates a mobile account. Throws an error with `code: 11000` when the number is already registered. */
export async function createMobileUser(name: string, mobile: string): Promise<MobileUserDoc> {
  const now = new Date();
  const id = newId(now);
  try {
    await run("INSERT INTO mobile_users (id, name, mobile, created_at) VALUES (?, ?, ?, ?)", [id, name, mobile, now]);
  } catch (error) {
    if (isDuplicateKey(error)) throw Object.assign(new Error("Mobile number already registered"), { code: 11000 });
    throw error;
  }
  return { _id: id, name, mobile, createdAt: now.toISOString() };
}

// ---------------------------------------------------------------- admin lists of students

export type StudentType = "account" | "mobile";

type StudentRow = {
  id: string;
  name: string | null;
  email?: string | null;
  mobile?: string | null;
  provider?: string | null;
  email_verified?: number | null;
  firebase_uid?: string | null;
  created_at: string | null;
  last_login_at?: string | null;
};

export type StudentDoc = {
  _id: string;
  name?: string;
  email?: string;
  mobile?: string;
  provider?: string;
  emailVerified?: boolean;
  firebaseUid?: string;
  createdAt?: string;
  lastLoginAt?: string;
};

function toStudentDoc(r: StudentRow): StudentDoc {
  const doc: StudentDoc = { _id: r.id };
  if (r.name != null) doc.name = r.name;
  if (r.email != null) doc.email = r.email;
  if (r.mobile != null) doc.mobile = r.mobile;
  if (r.provider != null) doc.provider = r.provider;
  if (r.email_verified != null) doc.emailVerified = !!r.email_verified;
  if (r.firebase_uid != null) doc.firebaseUid = r.firebase_uid;
  const created = iso(r.created_at);
  if (created) doc.createdAt = created;
  const login = iso(r.last_login_at);
  if (login) doc.lastLoginAt = login;
  return doc;
}

const STUDENT_TABLE = {
  account: { table: "auth_users", columns: "id, name, email, provider, email_verified, firebase_uid, created_at, last_login_at", search: ["name", "email"] },
  mobile: { table: "mobile_users", columns: "id, name, mobile, created_at", search: ["name", "mobile"] },
} as const;

export async function findStudent(type: StudentType, id: string): Promise<StudentDoc | null> {
  if (!isId(id)) return null;
  const t = STUDENT_TABLE[type];
  const row = await selectOne<StudentRow>(`SELECT ${t.columns} FROM ${t.table} WHERE id = ?`, [id]);
  return row ? toStudentDoc(row) : null;
}

/** A page of students, newest first, filtered by a case-insensitive search on name and email / mobile. */
export async function listStudents(type: StudentType, q: string, offset: number, limit: number): Promise<{ items: StudentDoc[]; total: number }> {
  const t = STUDENT_TABLE[type];
  const args: unknown[] = [];
  let where = "";
  if (q) {
    const text = likeText(q.toLowerCase());
    where = `WHERE ${t.search.map((f) => `LOWER(${f}) LIKE ?`).join(" OR ")}`;
    args.push(...t.search.map(() => text));
  }
  const [rows, total] = await Promise.all([
    select<StudentRow>(`SELECT ${t.columns} FROM ${t.table} ${where} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`, [...args, Math.floor(limit), Math.floor(offset)]),
    selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM ${t.table} ${where}`, args),
  ]);
  return { items: rows.map(toStudentDoc), total: num(total?.n) };
}

/** Total accounts and accounts created since `since`, for both kinds. */
export async function studentCounts(since: Date): Promise<{ email: number; emailRecent: number; mobile: number; mobileRecent: number }> {
  const row = await selectOne<Record<string, unknown>>(
    `SELECT (SELECT COUNT(*) FROM auth_users) AS email,
            (SELECT COUNT(*) FROM auth_users WHERE created_at >= ?) AS email_recent,
            (SELECT COUNT(*) FROM mobile_users) AS mobile,
            (SELECT COUNT(*) FROM mobile_users WHERE created_at >= ?) AS mobile_recent`,
    [since, since],
  );
  return { email: num(row?.email), emailRecent: num(row?.email_recent), mobile: num(row?.mobile), mobileRecent: num(row?.mobile_recent) };
}

// ---------------------------------------------------------------- test attempts

export type AttemptDoc = {
  _id: string;
  quizId: string | null;
  userId: string;
  answers: number[];
  score: number;
  completedAt: string | null;
  clientAttemptId?: string;
  clientStartedAt?: string;
  clientSubmittedAt?: string;
  createdAt: string | null;
  updatedAt: string | null;
};

type AttemptRow = {
  id: string;
  quiz_id: string | null;
  user_id: string;
  answers: unknown;
  score: number | null;
  completed_at: string | null;
  client_attempt_id: string | null;
  client_started_at: string | null;
  client_submitted_at: string | null;
  created_at: string | null;
  updated_at: string | null;
};

const ATTEMPT_COLUMNS =
  "id, quiz_id, user_id, answers, score, completed_at, client_attempt_id, client_started_at, client_submitted_at, created_at, updated_at";

function toAttempt(r: AttemptRow): AttemptDoc {
  const answers = typeof r.answers === "string" ? JSON.parse(r.answers) : r.answers;
  const doc: AttemptDoc = {
    _id: r.id,
    quizId: r.quiz_id,
    userId: r.user_id,
    answers: Array.isArray(answers) ? answers : [],
    score: num(r.score),
    completedAt: iso(r.completed_at),
    createdAt: iso(r.created_at),
    updatedAt: iso(r.updated_at),
  };
  if (r.client_attempt_id != null) doc.clientAttemptId = r.client_attempt_id;
  const started = iso(r.client_started_at);
  if (started) doc.clientStartedAt = started;
  const submitted = iso(r.client_submitted_at);
  if (submitted) doc.clientSubmittedAt = submitted;
  return doc;
}

export async function findAttempt(id: string): Promise<AttemptDoc | null> {
  if (!isId(id)) return null;
  const row = await selectOne<AttemptRow>(`SELECT ${ATTEMPT_COLUMNS} FROM quiz_attempts WHERE id = ?`, [id]);
  return row ? toAttempt(row) : null;
}

/** The attempt already saved for this client attempt id, if any. */
export async function findClientAttempt(quizId: string, userId: string, clientAttemptId: string): Promise<AttemptDoc | null> {
  const row = await selectOne<AttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS} FROM quiz_attempts WHERE user_id = ? AND quiz_id = ? AND client_attempt_id = ?`,
    [userId, quizId, clientAttemptId],
  );
  return row ? toAttempt(row) : null;
}

/** Saves an attempt. Throws an error with `code: 11000` when the same client attempt was already saved. */
export async function createAttempt(a: {
  quizId: string;
  userId: string;
  answers: number[];
  score: number;
  clientAttemptId?: string;
  clientStartedAt?: Date;
  clientSubmittedAt?: Date;
}): Promise<AttemptDoc> {
  const now = new Date();
  const id = newId(now);
  try {
    await run(
      `INSERT INTO quiz_attempts (id, quiz_id, user_id, answers, score, completed_at, client_attempt_id, client_started_at, client_submitted_at, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [id, a.quizId, a.userId, JSON.stringify(a.answers), a.score, now, a.clientAttemptId ?? null, a.clientStartedAt ?? null, a.clientSubmittedAt ?? null, now, now],
    );
  } catch (error) {
    if (isDuplicateKey(error)) throw Object.assign(new Error("Attempt already saved"), { code: 11000 });
    throw error;
  }
  return (await findAttempt(id))!;
}

/** One user's attempts, newest first (at most `limit`). */
export async function userAttempts(userId: string, limit = 500): Promise<AttemptDoc[]> {
  const rows = await select<AttemptRow>(
    `SELECT ${ATTEMPT_COLUMNS} FROM quiz_attempts WHERE user_id = ? ORDER BY completed_at DESC, id DESC LIMIT ?`,
    [userId, Math.floor(limit)],
  );
  return rows.map(toAttempt);
}

/** Total score per user, for the leaderboard rank. */
export async function scoreTotals(): Promise<{ userId: string; total: number }[]> {
  const rows = await select<{ user_id: string; total: unknown }>("SELECT user_id, SUM(score) AS total FROM quiz_attempts GROUP BY user_id");
  return rows.map((r) => ({ userId: r.user_id, total: num(r.total) }));
}

export async function countAttempts(quizIds: string[], ex?: Executor): Promise<number> {
  const ids = quizIds.filter(isId);
  if (!ids.length) return 0;
  return num((await selectOne<{ n: unknown }>(`SELECT COUNT(*) AS n FROM quiz_attempts WHERE quiz_id IN (${placeholders(ids.length)})`, ids, ex))?.n);
}

// ---------------------------------------------------------------- push subscriptions

export async function countPushSubscriptions(): Promise<number> {
  return num((await selectOne<{ n: unknown }>("SELECT COUNT(*) AS n FROM push_subscriptions"))?.n);
}

export async function allPushFids(): Promise<string[]> {
  return (await select<{ fid: string }>("SELECT fid FROM push_subscriptions")).map((r) => r.fid);
}

/** Saves a browser's subscription, or marks it as seen again. */
export async function savePushSubscription(fid: string): Promise<void> {
  const now = new Date();
  await run(
    `INSERT INTO push_subscriptions (id, fid, last_seen_at, created_at, updated_at) VALUES (?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE last_seen_at = VALUES(last_seen_at), updated_at = VALUES(updated_at)`,
    [newId(now), fid, now, now, now],
  );
}

export async function deletePushSubscriptions(fids: string[]): Promise<void> {
  for (let i = 0; i < fids.length; i += 500) {
    const part = fids.slice(i, i + 500);
    await run(`DELETE FROM push_subscriptions WHERE fid IN (${placeholders(part.length)})`, part);
  }
}

// ---------------------------------------------------------------- stored admin records (listed only)

export async function listAdmins(): Promise<{ _id: string; email: string; name: string; role: string; createdAt: string | null }[]> {
  const rows = await select<{ id: string; email: string; name: string | null; role: string | null; created_at: string | null }>(
    "SELECT id, email, name, role, created_at FROM admins ORDER BY id",
  );
  return rows.map((r) => ({ _id: r.id, email: r.email, name: r.name ?? "", role: r.role ?? "", createdAt: iso(r.created_at) }));
}
