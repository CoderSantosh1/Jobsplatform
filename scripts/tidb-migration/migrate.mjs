// SarkariResultsNow: copy test series + user data from MongoDB to TiDB (MySQL).
// Reads MONGODB_URI and TIDB_URL from .env (or the shell). Never prints either value.
// Safe to run again: each run empties the TiDB tables and copies everything fresh.
// The live site keeps using MongoDB; nothing in MongoDB is changed (read only).
import "dotenv/config";
import { readFile } from "node:fs/promises";
import { MongoClient, ObjectId } from "mongodb";
import mysql from "mysql2/promise";

const MONGODB_URI = process.env.MONGODB_URI?.trim();
const TIDB_URL = process.env.TIDB_URL?.trim();
const MONGODB_DB = process.env.MONGODB_DB?.trim(); // optional, if the URI has no database name
const BATCH = 400;

if (!MONGODB_URI || !TIDB_URL) {
  console.error("Put MONGODB_URI and TIDB_URL in the .env file first (see README).");
  process.exit(1);
}

const sid = (v) => (v == null ? null : String(v));
const dt = (v) => {
  if (v == null) return null;
  const d = v instanceof Date ? v : new Date(v);
  return Number.isNaN(d.getTime()) ? null : d;
};
const json = (v) => (v == null ? null : JSON.stringify(v));
const num = (v) => (v == null || v === "" || Number.isNaN(Number(v)) ? null : Number(v));
// Everything not mapped to a column goes to `extra`, so no field is lost.
function rest(doc, known) {
  const out = {};
  for (const [k, v] of Object.entries(doc)) if (!known.includes(k)) out[k] = v instanceof ObjectId ? String(v) : v;
  return Object.keys(out).length ? JSON.stringify(out) : null;
}

const mongo = new MongoClient(MONGODB_URI);
await mongo.connect();
const db = MONGODB_DB ? mongo.db(MONGODB_DB) : mongo.db();
console.log(`MongoDB database: ${db.databaseName}`);

const url = new URL(TIDB_URL);
const tidb = await mysql.createConnection({
  host: url.hostname,
  port: Number(url.port || 4000),
  user: decodeURIComponent(url.username),
  password: decodeURIComponent(url.password),
  ssl: { minVersion: "TLSv1.2", rejectUnauthorized: true },
  multipleStatements: true,
  charset: "utf8mb4",
  timezone: "Z", // store every date in UTC, the same way the site writes them
});

// 1) Tables
// Fresh copy every run, so TiDB always mirrors MongoDB exactly and always has the latest table layout.
await tidb.query("CREATE DATABASE IF NOT EXISTS sarkariresultsnow CHARACTER SET utf8mb4 COLLATE utf8mb4_bin");
await tidb.query("USE sarkariresultsnow");
for (const t of ["quiz_categories", "quiz_subcategories", "quizzes", "questions", "quiz_attempts", "auth_users", "mobile_users", "push_subscriptions", "admins"]) {
  await tidb.query(`DROP TABLE IF EXISTS ${t}`);
}
const schema = await readFile(new URL("./schema.sql", import.meta.url), "utf8");
await tidb.query(schema);

async function upsert(table, cols, rows) {
  if (!rows.length) return;
  const ph = `(${cols.map(() => "?").join(",")})`;
  const upd = cols.filter((c) => c !== "id").map((c) => `${c}=VALUES(${c})`).join(",");
  for (let i = 0; i < rows.length; i += BATCH) {
    const part = rows.slice(i, i + BATCH);
    await tidb.query(`INSERT INTO ${table} (${cols.join(",")}) VALUES ${part.map(() => ph).join(",")} ON DUPLICATE KEY UPDATE ${upd}`, part.flat());
  }
}

async function copy(collection, table, cols, map, { filter = {} } = {}) {
  const exists = (await db.listCollections({ name: collection }).toArray()).length > 0;
  if (!exists) {
    console.log(`- ${collection}: not in MongoDB, skipped`);
    return 0;
  }
  let n = 0;
  let buf = [];
  for await (const doc of db.collection(collection).find(filter)) {
    const r = map(doc);
    if (Array.isArray(r[0])) buf.push(...r);
    else buf.push(r);
    n++;
    if (buf.length >= 2000) {
      await upsert(table, cols, buf);
      buf = [];
      if (process.stdout.isTTY) process.stdout.write(`\r  ${collection}: ${n}`);
    }
  }
  await upsert(table, cols, buf);
  console.log(`${process.stdout.isTTY ? "\r" : ""}- ${collection} -> ${table}: ${n} documents`);
  return n;
}

const quizCount = await db.collection("quizzes").estimatedDocumentCount();
if (!quizCount) {
  console.error("MongoDB 'quizzes' is empty in this database. Check the database name in MONGODB_URI (or set MONGODB_DB).");
  process.exit(1);
}

// 2) Test series
await copy("quizcategories", "quiz_categories", ["id", "name", "icon", "extra"], (d) => [
  sid(d._id), d.name, d.icon ?? "", rest(d, ["_id", "name", "icon", "subcategories", "__v"]),
]);
// Subcategories live inside each category document.
{
  const rows = [];
  for await (const c of db.collection("quizcategories").find()) {
    (c.subcategories || []).forEach((s, i) => {
      rows.push([sid(s._id ?? new ObjectId()), sid(c._id), i, s.name, s.icon ?? "", rest(s, ["_id", "name", "icon"])]);
    });
  }
  await tidb.query("DELETE FROM quiz_subcategories");
  await upsert("quiz_subcategories", ["id", "category_id", "position", "name", "icon", "extra"], rows);
  console.log(`- quizcategories.subcategories -> quiz_subcategories: ${rows.length}`);
}

// question id -> the quiz whose questions list contains it, and its place in that list. A test shows exactly the
// questions in its list (like MongoDB's populate), so that quiz wins over the question's own quizId.
const position = new Map();
await copy(
  "quizzes",
  "quizzes",
  ["id", "title", "description", "time_limit", "total_marks", "category", "subcategory", "status", "question_count", "created_at", "updated_at", "extra"],
  (d) => {
    (d.questions || []).forEach((q, i) => {
      if (!position.has(String(q))) position.set(String(q), { quiz: sid(d._id), i });
    });
    return [
      sid(d._id), d.title ?? "", d.description ?? "", num(d.timeLimit), num(d.totalMarks), d.category ?? null, d.subcategory ?? null,
      d.status ?? "draft", (d.questions || []).length, dt(d.createdAt), dt(d.updatedAt),
      rest(d, ["_id", "title", "description", "timeLimit", "totalMarks", "category", "subcategory", "status", "questions", "createdAt", "updatedAt", "__v"]),
    ];
  },
);
await copy(
  "questions",
  "questions",
  ["id", "quiz_id", "position", "text", "options", "correct_answer", "created_at", "updated_at", "extra"],
  (d) => [
    sid(d._id), position.get(String(d._id))?.quiz ?? sid(d.quizId), position.get(String(d._id))?.i ?? null, d.text ?? "",
    json(d.options || []), d.correctAnswer == null ? null : String(d.correctAnswer), dt(d.createdAt), dt(d.updatedAt),
    rest(d, ["_id", "quizId", "text", "options", "correctAnswer", "createdAt", "updatedAt", "__v"]),
  ],
);

// A test's question count is the questions it really shows (a list entry whose question was deleted is not counted).
await tidb.query(
  "UPDATE quizzes q SET question_count = (SELECT COUNT(*) FROM questions x WHERE x.quiz_id = q.id AND x.position IS NOT NULL)",
);

// 3) User data
await copy(
  "quizattempts",
  "quiz_attempts",
  ["id", "quiz_id", "user_id", "answers", "score", "completed_at", "client_attempt_id", "client_started_at", "client_submitted_at", "created_at", "updated_at", "extra"],
  (d) => [
    sid(d._id), sid(d.quizId), String(d.userId ?? ""), json(d.answers || []), num(d.score), dt(d.completedAt), d.clientAttemptId ?? null,
    dt(d.clientStartedAt), dt(d.clientSubmittedAt), dt(d.createdAt), dt(d.updatedAt),
    rest(d, ["_id", "quizId", "userId", "answers", "score", "completedAt", "clientAttemptId", "clientStartedAt", "clientSubmittedAt", "createdAt", "updatedAt", "__v"]),
  ],
);
await copy(
  "authusers",
  "auth_users",
  ["id", "firebase_uid", "email", "name", "provider", "email_verified", "last_login_at", "created_at", "updated_at", "extra"],
  (d) => [
    sid(d._id), d.firebaseUid, d.email ?? null, d.name ?? null, d.provider ?? null, d.emailVerified ? 1 : 0, dt(d.lastLoginAt),
    dt(d.createdAt), dt(d.updatedAt),
    rest(d, ["_id", "firebaseUid", "email", "name", "provider", "emailVerified", "lastLoginAt", "createdAt", "updatedAt", "__v"]),
  ],
);
await copy("users", "mobile_users", ["id", "name", "mobile", "created_at", "extra"], (d) => [
  sid(d._id), d.name ?? null, d.mobile == null ? null : String(d.mobile), dt(d.createdAt), rest(d, ["_id", "name", "mobile", "createdAt", "__v"]),
]);
await copy("pushsubscriptions", "push_subscriptions", ["id", "fid", "last_seen_at", "created_at", "updated_at", "extra"], (d) => [
  sid(d._id), d.fid, dt(d.lastSeenAt), dt(d.createdAt), dt(d.updatedAt), rest(d, ["_id", "fid", "lastSeenAt", "createdAt", "updatedAt", "__v"]),
]);
await copy("admins", "admins", ["id", "email", "password_hash", "name", "role", "created_at", "updated_at", "extra"], (d) => [
  sid(d._id), d.email, d.password ?? null, d.name ?? null, d.role ?? null, dt(d.createdAt), dt(d.updatedAt),
  rest(d, ["_id", "email", "password", "name", "role", "createdAt", "updatedAt", "__v"]),
]);

// 4) Check: MongoDB count vs TiDB count for every table
const checks = [
  ["quizcategories", "quiz_categories"],
  ["quizzes", "quizzes"],
  ["questions", "questions"],
  ["quizattempts", "quiz_attempts"],
  ["authusers", "auth_users"],
  ["users", "mobile_users"],
  ["pushsubscriptions", "push_subscriptions"],
  ["admins", "admins"],
];
console.log("\nCheck (MongoDB -> TiDB):");
let bad = 0;
for (const [c, t] of checks) {
  const m = await db.collection(c).countDocuments();
  const [[{ n }]] = await tidb.query(`SELECT COUNT(*) AS n FROM ${t}`);
  const ok = Number(n) === m;
  if (!ok) bad++;
  console.log(`  ${ok ? "OK  " : "DIFF"} ${c}: ${m}  ->  ${t}: ${n}`);
}
const subM = (await db.collection("quizcategories").aggregate([{ $project: { n: { $size: { $ifNull: ["$subcategories", []] } } } }, { $group: { _id: null, n: { $sum: "$n" } } }]).toArray())[0]?.n ?? 0;
const [[{ n: subT }]] = await tidb.query("SELECT COUNT(*) AS n FROM quiz_subcategories");
console.log(`  ${Number(subT) === subM ? "OK  " : "DIFF"} subcategories: ${subM}  ->  ${subT}`);
if (Number(subT) !== subM) bad++;

// Spot check 200 random questions field by field
const sample = await db.collection("questions").aggregate([{ $sample: { size: 200 } }]).toArray();
let mismatch = 0;
for (const q of sample) {
  const [[row]] = await tidb.query("SELECT text, options, correct_answer, quiz_id FROM questions WHERE id=?", [String(q._id)]);
  const opts = typeof row?.options === "string" ? JSON.parse(row.options) : row?.options;
  if (!row || row.text !== (q.text ?? "") || JSON.stringify(opts) !== JSON.stringify(q.options || []) || row.correct_answer !== (q.correctAnswer == null ? null : String(q.correctAnswer)) || row.quiz_id !== (position.get(String(q._id))?.quiz ?? sid(q.quizId))) mismatch++;
}
console.log(`  ${mismatch ? "DIFF" : "OK  "} 200 random questions compared field by field: ${mismatch} different`);
if (mismatch) bad++;

// Spot check 100 random tests: the same questions, in the same order, as MongoDB shows them.
const quizSample = await db.collection("quizzes").aggregate([{ $sample: { size: 100 } }, { $project: { questions: 1 } }]).toArray();
let orderDiff = 0;
for (const qz of quizSample) {
  const ids = (qz.questions || []).map(String);
  const existing = new Set((await db.collection("questions").find({ _id: { $in: qz.questions || [] } }, { projection: { _id: 1 } }).toArray()).map((d) => String(d._id)));
  const want = ids.filter((id, i) => existing.has(id) && ids.indexOf(id) === i && position.get(id)?.quiz === sid(qz._id));
  const [rows] = await tidb.query("SELECT id FROM questions WHERE quiz_id=? AND position IS NOT NULL ORDER BY position, id", [sid(qz._id)]);
  if (JSON.stringify(rows.map((r) => r.id)) !== JSON.stringify(want)) orderDiff++;
}
console.log(`  ${orderDiff ? "DIFF" : "OK  "} 100 random tests, questions and their order: ${orderDiff} different`);
if (orderDiff) bad++;

console.log(bad ? `\nFinished with ${bad} difference(s). Send this output to Claude.` : "\nAll done. Every count matches.");
await mongo.close();
await tidb.end();
