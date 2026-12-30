// TiDB Cloud (MySQL) access for test series and user data. Server only.
//
// Uses TiDB's HTTP driver, which works the same on Vercel and on Cloudflare Workers (no TCP sockets needed).
// Jobs, results and the other posts stay on MongoDB; only these tables live here:
// quizzes, questions, quiz_categories, quiz_subcategories, quiz_attempts, auth_users, mobile_users,
// push_subscriptions, admins, test_feedback, test_feedback_messages, email_otps, email_otp_daily (see scripts/tidb-migration/schema.sql).
import { connect, type Connection, type FullResult } from "@tidbcloud/serverless";

type Conn = Connection<{ url: string; database: string }>;

/** Anything that can run a statement: the shared connection or an open transaction. */
export type Executor = {
  execute(query: string, args?: unknown[] | null, options?: { fullResult?: boolean }): Promise<unknown>;
};

let shared: Conn | null = null;

// The driver sends every query with `cache: "no-store"`. Inside Next.js that marks the page as dynamic, so a page
// that uses `revalidate` (home, /[exam], /test-series/...) fails with DYNAMIC_SERVER_USAGE when it is rendered
// on demand. Dropping the cache option keeps those pages static and revalidated on their own schedule.
// Next.js never caches these POST requests, so every query still reads fresh data.
const plainFetch: typeof fetch = (input, init) => {
  if (!init) return fetch(input);
  const { cache, ...rest } = init;
  return fetch(input, rest);
};

// Read when the first query runs, not when the module loads: `next build` imports every route.
function connection(): Conn {
  if (shared) return shared;
  const url = process.env.TIDB_URL?.trim();
  if (!url) throw new Error("Please define the TIDB_URL environment variable");
  if (!url.startsWith("mysql://")) throw new Error('Invalid TIDB_URL. It must start with "mysql://"');
  // The database is always set here, so a connection string that ends in /test (TiDB's default) still works.
  shared = connect({ url, database: process.env.TIDB_DATABASE?.trim() || "sarkariresultsnow", fetch: plainFetch });
  return shared;
}

/** Rows of a SELECT. `?` placeholders only (never put a literal "?" inside the SQL text itself). */
export async function select<T = Record<string, unknown>>(query: string, args: unknown[] = [], ex?: Executor): Promise<T[]> {
  return (await (ex ?? connection()).execute(query, args.length ? args : null)) as T[];
}

/** The first row of a SELECT, or null. */
export async function selectOne<T = Record<string, unknown>>(query: string, args: unknown[] = [], ex?: Executor): Promise<T | null> {
  return (await select<T>(query, args, ex))[0] ?? null;
}

/** INSERT / UPDATE / DELETE. Returns how many rows changed. */
export async function run(query: string, args: unknown[] = [], ex?: Executor): Promise<number> {
  const result = (await (ex ?? connection()).execute(query, args.length ? args : null, { fullResult: true })) as FullResult;
  return result.rowsAffected ?? 0;
}

/** Runs `fn` in one transaction: everything is saved, or nothing is. */
export async function transaction<T>(fn: (tx: Executor) => Promise<T>): Promise<T> {
  const tx = await connection().begin();
  try {
    const value = await fn(tx);
    await tx.commit();
    return value;
  } catch (error) {
    await tx.rollback().catch(() => {});
    throw error;
  }
}

/** A row count from COUNT(*) or SUM(), which the driver returns as a string. */
export function num(value: unknown): number {
  const n = Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
}

/** True when the error is a unique key clash (MySQL error 1062). */
export function isDuplicateKey(error: unknown): boolean {
  const e = error as { message?: string; details?: { code?: unknown; message?: string } | null };
  return String(e?.details?.code ?? "") === "1062" || /Duplicate entry/i.test(`${e?.message ?? ""} ${e?.details?.message ?? ""}`);
}

const ID_PATTERN = /^[a-f0-9]{24}$/i;

/** A 24-character id in the same format as MongoDB's ObjectId, so links and saved ids keep working. */
export function isId(value: unknown): value is string {
  return typeof value === "string" && ID_PATTERN.test(value);
}

/** A new id: 4 bytes of creation time (seconds), then 8 random bytes, like a MongoDB ObjectId. */
export function newId(at: Date = new Date()): string {
  const seconds = Math.floor(at.getTime() / 1000).toString(16).padStart(8, "0");
  const random = new Uint8Array(8);
  globalThis.crypto.getRandomValues(random);
  return seconds + Array.from(random, (b) => b.toString(16).padStart(2, "0")).join("");
}

/** When an id was created (the first 8 hex digits are seconds since 1970). */
export function idTime(id: string): Date {
  return new Date(parseInt(id.slice(0, 8), 16) * 1000);
}

/** The smallest id created at or after `at`, for "created since" filters on the id column. */
export function idFrom(at: Date): string {
  return Math.floor(at.getTime() / 1000).toString(16).padStart(8, "0") + "0000000000000000";
}

/** A DATETIME value from TiDB (stored in UTC, returned as "YYYY-MM-DD HH:MM:SS.fff") as an ISO string, or null. */
export function iso(value: unknown): string | null {
  if (value == null || value === "") return null;
  if (value instanceof Date) return value.toISOString();
  const text = String(value).trim();
  const d = new Date(/[zZ]|[+-]\d\d:?\d\d$/.test(text) ? text : `${text.replace(" ", "T")}Z`);
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
}

/** Same as iso(), as a Date. */
export function toDate(value: unknown): Date | null {
  const s = iso(value);
  return s ? new Date(s) : null;
}

/** "a, b" ? placeholders for an IN (...) list. Callers must not pass an empty list. */
export function placeholders(count: number): string {
  return Array.from({ length: count }, () => "?").join(", ");
}

/** Escapes % and _ so text is matched literally inside LIKE. */
export function likeText(text: string): string {
  return `%${text.replace(/[\\%_]/g, (c) => `\\${c}`)}%`;
}
