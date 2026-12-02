// Topic clusters: posts that share an `examKey` (notification → admit card → answer key → result) plus the exam's
// test-series page. Server only.
import { cache } from "react";
import { connectToDatabase } from "@/lib/db";
import { MODELS, PUBLIC_FILTER, type RelatedLink } from "@/lib/content";
import { getCategoryGroups } from "@/lib/quizzes";
import { withoutRedirectedPosts } from "@/lib/live-redirects";
import { CONSOLIDATED_TEST_SERIES_SOURCES } from "@/lib/test-series-seo";
import { examKeyLabel, examKeyRegexSource, isValidExamKey, matchTestSeries } from "@/lib/exam-key";
import { detailPath, type Section } from "@/lib/slug";

export type ExamCluster = {
  /** Readable exam name, e.g. "SSC CHSL 2026". */
  name: string;
  posts: RelatedLink[];
  testSeries: { href: string; name: string } | null;
};

async function postsMatching(filter: Record<string, unknown>, excludeId?: string, perSection = 5): Promise<RelatedLink[]> {
  await connectToDatabase();
  const found = await Promise.all(
    (Object.keys(MODELS) as Section[]).map(async (s) => {
      const rows = await MODELS[s]
        .find({ ...PUBLIC_FILTER[s], ...filter, ...(excludeId && { _id: { $ne: excludeId } }) })
        .select("_id title")
        .sort({ _id: -1 })
        .limit(perSection)
        .lean<{ _id: unknown; title: string }[]>();
      return (await withoutRedirectedPosts(s, rows)).map((r) => ({ href: detailPath(s, r), title: r.title, section: s }));
    }),
  );
  return found.flat();
}

/** "More on <exam>" for a post page: other posts with the same examKey (all sections) and the matching mock test. */
export const getExamCluster = cache(async (doc: { _id: unknown; examKey?: string }): Promise<ExamCluster | null> => {
  const key = doc.examKey?.trim();
  if (!isValidExamKey(key)) return null;
  try {
    const [posts, groups] = await Promise.all([postsMatching({ examKey: key }, String(doc._id)), getCategoryGroups()]);
    const testSeries = matchTestSeries(key, groups, CONSOLIDATED_TEST_SERIES_SOURCES);
    if (!posts.length && !testSeries) return null;
    return { name: examKeyLabel(key!), posts, testSeries };
  } catch (error) {
    console.error("getExamCluster failed", error);
    return null;
  }
});

/** Posts whose examKey belongs to a test-series exam (e.g. "ssc-chsl" matches "ssc-chsl-2026"), grouped by section. */
export const getExamUpdatesForSeries = cache(async (examSlug: string, perSection = 5): Promise<RelatedLink[]> => {
  if (!examSlug) return [];
  try {
    return await postsMatching({ examKey: { $regex: examKeyRegexSource(examSlug) } }, undefined, perSection);
  } catch (error) {
    console.error("getExamUpdatesForSeries failed", error);
    return [];
  }
});
