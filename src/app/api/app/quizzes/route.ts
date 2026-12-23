import { NextResponse } from "next/server";
import { findQuizzes } from "@/lib/quizzes";
import { logMongoError } from "@/lib/mongo-error";

// Public list for the mobile app: one exam's tests, without any questions or answers.
export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const category = params.get("category")?.trim();
  const subcategory = params.get("subcategory")?.trim();
  if (!category || category.length > 100 || (subcategory && subcategory.length > 100)) {
    return NextResponse.json({ success: false, error: "category is required" }, { status: 400 });
  }
  try {
    const data = await findQuizzes(subcategory ? { category, subcategory } : { category }, 200);
    return NextResponse.json(
      { success: true, data },
      { headers: { "Cache-Control": "public, s-maxage=600, stale-while-revalidate=3600" } },
    );
  } catch (error) {
    logMongoError("app_quiz_list_failed", error, { category, subcategory });
    return NextResponse.json({ success: false, error: "Failed to fetch quizzes" }, { status: 500 });
  }
}
