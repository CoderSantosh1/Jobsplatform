import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { transaction } from "@/lib/sql/db";
import { listQuizzes, moveQuizzes, type QuizDoc } from "@/lib/sql/quiz-store";
import { countAttempts } from "@/lib/sql/user-store";
import { CONSOLIDATED_TEST_SERIES_REDIRECTS } from "@/lib/test-series-seo";
import { slugify } from "@/lib/slug";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Pair = {
  sourcePath: string;
  destinationPath: string;
  sourceCatSlug: string;
  sourceSubSlug: string;
  destCatSlug: string;
  destSubSlug: string;
};

function parsePairs(): Pair[] {
  return CONSOLIDATED_TEST_SERIES_REDIRECTS.map((r) => {
    const [, , sc, ss] = r.source.split("/");
    const [, , dc, ds] = r.destination.split("/");
    return {
      sourcePath: r.source,
      destinationPath: r.destination,
      sourceCatSlug: sc,
      sourceSubSlug: ss,
      destCatSlug: dc,
      destSubSlug: ds,
    };
  });
}

async function buildPreview(all?: QuizDoc[]) {
  const quizzes = all ?? (await listQuizzes({}));

  const pairs = parsePairs();
  const previews = await Promise.all(
    pairs.map(async (p) => {
      const srcQuizzes = quizzes.filter(
        (q) => slugify(q.category) === p.sourceCatSlug && slugify(q.subcategory) === p.sourceSubSlug,
      );
      const destQuizzes = quizzes.filter(
        (q) => slugify(q.category) === p.destCatSlug && slugify(q.subcategory) === p.destSubSlug,
      );
      const srcQuizIds = srcQuizzes.map((q) => q._id);
      const questionCount = srcQuizzes.reduce((n, q) => n + (q.questionCount ?? 0), 0);
      const attemptCount = srcQuizIds.length ? await countAttempts(srcQuizIds) : 0;

      const destTitles = new Set(destQuizzes.map((q) => q.title.trim().toLowerCase()));
      const duplicateQuizTitles = srcQuizzes.filter((q) => destTitles.has(q.title.trim().toLowerCase())).map((q) => q.title);

      // Resolve canonical destination category/subcategory display names from existing destination quizzes.
      const destCategoryName =
        destQuizzes[0]?.category ??
        quizzes.find((q) => slugify(q.category) === p.destCatSlug)?.category ??
        p.destCatSlug;
      const destSubcategoryName = destQuizzes[0]?.subcategory ?? srcQuizzes[0]?.subcategory ?? p.destSubSlug;

      return {
        ...p,
        destCategoryName,
        destSubcategoryName,
        sourceQuizCount: srcQuizzes.length,
        destinationQuizCount: destQuizzes.length,
        sourceQuestionCount: questionCount,
        sourceAttemptCount: attemptCount,
        duplicateQuizTitles,
        sourceQuizIds: srcQuizIds.map(String),
      };
    }),
  );

  return previews;
}

/** Dry-run preview of the 6 CONSOLIDATE test-series pairs, quiz/question/attempt counts, and duplicate checks. */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  try {
    const pairs = await buildPreview();
    return NextResponse.json({ success: true, data: { pairs } });
  } catch (error) {
    console.error("test-series consolidation preview failed", error);
    return NextResponse.json({ success: false, error: "Could not load consolidation preview." }, { status: 500 });
  }
}

/**
 * Execute safe consolidation (requires `{ confirm: true }`).
 * Reassigns the quizzes' category and subcategory in place inside one TiDB transaction,
 * keeping every quiz id, question and attempt reference without deleting records.
 */
export async function POST(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const body = (await request.json().catch(() => ({}))) as { confirm?: boolean };
  if (body.confirm !== true) {
    return NextResponse.json({ success: false, error: "Explicit confirmation (confirm: true) is required." }, { status: 400 });
  }

  try {
    const quizzes = await listQuizzes({});
    const previews = await buildPreview(quizzes);
    let migratedQuizzes = 0;

    await transaction(async (tx) => {
      for (const p of previews) {
        if (p.sourceQuizIds.length === 0) continue;
        const sourceIds = new Set(p.sourceQuizIds);
        // Skip quizzes whose exact title already exists in the destination to prevent duplicate quiz titles.
        const destTitleSet = new Set(
          quizzes
            .filter((q) => !sourceIds.has(q._id) && slugify(q.category) === p.destCatSlug && slugify(q.subcategory) === p.destSubSlug)
            .map((q) => q.title.trim().toLowerCase()),
        );
        const safeIds = quizzes
          .filter((q) => sourceIds.has(q._id) && !destTitleSet.has(q.title.trim().toLowerCase()))
          .map((q) => q._id);
        if (safeIds.length > 0) {
          migratedQuizzes += await moveQuizzes(safeIds, p.destCategoryName, p.destSubcategoryName, tx);
        }
      }
    });

    return NextResponse.json({
      success: true,
      data: { migratedQuizzes, pairsChecked: previews.length },
    });
  } catch (error) {
    console.error("test-series consolidation failed", error);
    return NextResponse.json({ success: false, error: "Could not execute test-series consolidation." }, { status: 500 });
  }
}
