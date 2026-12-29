import { NextResponse } from "next/server";
import { verifyAdminAuthorization } from "@/lib/admin-auth";
import { summarizeAttempts, type AttemptRow } from "@/lib/attempt-stats";
import { isId } from "@/lib/sql/db";
import { listQuizzes } from "@/lib/sql/quiz-store";
import { findStudent, listStudents, userAttempts, type StudentDoc } from "@/lib/sql/user-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

const toStudent = (u: StudentDoc) => ({
  id: String(u._id),
  name: u.name ?? "",
  email: u.email ?? "",
  mobile: u.mobile ?? "",
  provider: u.provider ?? "",
  emailVerified: !!u.emailVerified,
  firebaseUid: u.firebaseUid ?? "",
  createdAt: u.createdAt ?? null,
  lastLoginAt: u.lastLoginAt ?? null,
});

/** Test history of one student. Attempts are stored under the account id, or the mobile number for mobile accounts. */
async function testHistory(userId: string) {
  const attempts = await userAttempts(userId, 500);

  const ids = [...new Set(attempts.map((a) => String(a.quizId)))].filter(isId);
  const quizzes = await listQuizzes({ ids });
  const byId = new Map(quizzes.map((q) => [String(q._id), q]));

  const rows: AttemptRow[] = attempts.map((a) => {
    const quizId = String(a.quizId);
    const quiz = byId.get(quizId);
    return {
      _id: String(a._id),
      quizId,
      score: a.score,
      total: quiz?.questionCount || a.answers?.length || 0,
      completedAt: new Date(a.completedAt ?? a.createdAt ?? Date.now()).toISOString(),
      quiz: quiz ? { _id: quizId, title: quiz.title } : null,
    };
  });

  return { stats: summarizeAttempts(rows), attempts: rows.slice(0, 50) };
}

/**
 * Student accounts, for the admin panel only and read-only.
 * `type` is "account" (Google / email, `auth_users`) or "mobile" (older mobile accounts, `mobile_users`).
 * With `id`: one student and their test history. Without: a page of students, newest first, filtered by `q`.
 */
export async function GET(request: Request) {
  const auth = verifyAdminAuthorization(request.headers.get("authorization"));
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const params = new URL(request.url).searchParams;
  const type = params.get("type") === "mobile" ? "mobile" : "account";
  const id = params.get("id");

  try {
    if (id) {
      const doc = await findStudent(type, id);
      if (!doc) return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
      const student = toStudent(doc);
      const attemptKey = type === "mobile" ? student.mobile : student.id;
      const history = attemptKey ? await testHistory(attemptKey) : { stats: summarizeAttempts([]), attempts: [] };
      return NextResponse.json({ success: true, data: { student, ...history } });
    }

    const q = (params.get("q") ?? "").trim().slice(0, 100);
    const page = Math.max(0, Math.floor(Number(params.get("page")) || 0));
    const { items, total } = await listStudents(type, q, page * PAGE_SIZE, PAGE_SIZE);

    return NextResponse.json({
      success: true,
      data: { items: items.map(toStudent), total, page, pages: Math.ceil(total / PAGE_SIZE) },
    });
  } catch (error) {
    console.error("admin students failed", error);
    return NextResponse.json({ success: false, error: "Could not load students." }, { status: 500 });
  }
}
