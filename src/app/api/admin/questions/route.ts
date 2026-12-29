import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { countQuestions, duplicateQuestions, questionBankPage, quizCategoryNames } from "@/lib/sql/quiz-store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const PAGE = 25;

/**
 * Question bank: every question across all mock tests, searchable and filterable by category.
 * Admin only and read-only (questions are edited inside their test, so question IDs never change here).
 */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const p = new URL(request.url).searchParams;
  const q = (p.get("q") ?? "").trim().slice(0, 200);
  const category = (p.get("category") ?? "").trim();
  const duplicates = p.get("duplicates") === "1";
  const page = Math.max(0, Math.floor(Number(p.get("page")) || 0));
  try {
    const where = { ...(q && { text: q }), ...(category && { category }) };

    const [categories, totalQuestions] = await Promise.all([quizCategoryNames(), countQuestions()]);
    const base = { totalQuestions, page, pageSize: PAGE, categories };

    if (duplicates) {
      // The same question text used more than once (shared questions make exam pages look alike).
      const { total, rows } = await duplicateQuestions(where, page * PAGE, PAGE);
      return NextResponse.json({ success: true, data: { ...base, mode: "duplicates", total, rows } });
    }

    const [total, rows] = await Promise.all([
      q || category ? countQuestions(where) : Promise.resolve(totalQuestions),
      questionBankPage(where, page * PAGE, PAGE),
    ]);
    return NextResponse.json({ success: true, data: { ...base, mode: "list", total, rows } });
  } catch (error) {
    console.error("admin question bank failed", error);
    return NextResponse.json({ success: false, error: "Could not load questions." }, { status: 500 });
  }
}
