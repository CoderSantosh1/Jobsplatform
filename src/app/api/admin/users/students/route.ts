import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { verifyAdminAuthorization } from "@/lib/admin-auth";
import { summarizeAttempts, type AttemptRow } from "@/lib/attempt-stats";
import { connectToDatabase } from "@/lib/db";
import AuthUser from "@/lib/models/AuthUser";
import Quiz from "@/lib/models/Quiz";
import QuizAttempt from "@/lib/models/QuizAttempt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

type StudentDoc = {
  _id: unknown;
  name?: string;
  email?: string;
  mobile?: string;
  provider?: string;
  emailVerified?: boolean;
  firebaseUid?: string;
  createdAt?: Date;
  lastLoginAt?: Date;
};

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
  const attempts = await QuizAttempt.find({ userId })
    .sort({ completedAt: -1 })
    .limit(500)
    .select("quizId score answers completedAt")
    .lean<{ _id: unknown; quizId: unknown; score: number; answers?: number[]; completedAt: Date }[]>();

  const ids = [...new Set(attempts.map((a) => String(a.quizId)))].filter((id) => mongoose.isValidObjectId(id));
  const quizzes = await Quiz.aggregate<{ _id: unknown; title: string; questionCount: number }>([
    { $match: { _id: { $in: ids.map((id) => new mongoose.Types.ObjectId(id)) } } },
    { $project: { title: 1, questionCount: { $size: { $ifNull: ["$questions", []] } } } },
  ]);
  const byId = new Map(quizzes.map((q) => [String(q._id), q]));

  const rows: AttemptRow[] = attempts.map((a) => {
    const quizId = String(a.quizId);
    const quiz = byId.get(quizId);
    return {
      _id: String(a._id),
      quizId,
      score: a.score,
      total: quiz?.questionCount || a.answers?.length || 0,
      completedAt: new Date(a.completedAt).toISOString(),
      quiz: quiz ? { _id: quizId, title: quiz.title } : null,
    };
  });

  return { stats: summarizeAttempts(rows), attempts: rows.slice(0, 50) };
}

/**
 * Student accounts, for the admin panel only and read-only.
 * `type` is "account" (Google / email, `authusers`) or "mobile" (older `users` collection).
 * With `id`: one student and their test history. Without: a page of students, newest first, filtered by `q`.
 */
export async function GET(request: Request) {
  const auth = verifyAdminAuthorization(request.headers.get("authorization"));
  if (!auth.ok) return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });

  const params = new URL(request.url).searchParams;
  const type = params.get("type") === "mobile" ? "mobile" : "account";
  const id = params.get("id");

  try {
    await connectToDatabase();
    const collection = type === "mobile" ? mongoose.connection.db!.collection("users") : AuthUser.collection;

    if (id) {
      const doc = mongoose.isValidObjectId(id) ? await collection.findOne({ _id: new mongoose.Types.ObjectId(id) }) : null;
      if (!doc) return NextResponse.json({ success: false, error: "Student not found." }, { status: 404 });
      const student = toStudent(doc as StudentDoc);
      const attemptKey = type === "mobile" ? student.mobile : student.id;
      const history = attemptKey ? await testHistory(attemptKey) : { stats: summarizeAttempts([]), attempts: [] };
      return NextResponse.json({ success: true, data: { student, ...history } });
    }

    const q = (params.get("q") ?? "").trim().slice(0, 100);
    const page = Math.max(0, Math.floor(Number(params.get("page")) || 0));
    const pattern = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    const searchFields = type === "mobile" ? ["name", "mobile"] : ["name", "email"];
    const filter = q ? { $or: searchFields.map((field) => ({ [field]: pattern })) } : {};

    const [docs, total] = await Promise.all([
      collection.find(filter).sort({ createdAt: -1 }).skip(page * PAGE_SIZE).limit(PAGE_SIZE).toArray(),
      collection.countDocuments(filter),
    ]);

    return NextResponse.json({
      success: true,
      data: { items: docs.map((d) => toStudent(d as StudentDoc)), total, page, pages: Math.ceil(total / PAGE_SIZE) },
    });
  } catch (error) {
    console.error("admin students failed", error);
    return NextResponse.json({ success: false, error: "Could not load students." }, { status: 500 });
  }
}
