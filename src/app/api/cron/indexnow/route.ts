import { NextResponse } from "next/server";
import { getSitemapEntries, type SitemapName } from "@/lib/sitemap";
import { submitToIndexNow } from "@/lib/indexnow";
import { isAuthorizedCron, recentPostUrls, CATCHUP_HOURS } from "@/lib/indexnow-catchup";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const POST_SITEMAPS: SitemapName[] = ["jobs", "results", "admit-cards", "answer-keys", "admissions"];

/**
 * Vercel Cron (see vercel.json), once a day: re-send to IndexNow every public post changed in the last 48 hours.
 * Uses the sitemap lists, so drafts, redirected posts and duplicate copies are never sent.
 */
export async function GET(request: Request) {
  const ok = isAuthorizedCron(
    { authorization: request.headers.get("authorization"), userAgent: request.headers.get("user-agent") },
    process.env.CRON_SECRET,
  );
  if (!ok) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    const lists = await Promise.all(POST_SITEMAPS.map((name) => getSitemapEntries(name)));
    const urls = recentPostUrls(lists.flat(), new Date());
    const status = urls.length ? await submitToIndexNow(urls) : null;
    console.info(JSON.stringify({ event: "indexnow_catchup", hours: CATCHUP_HOURS, urls: urls.length, status }));
    return NextResponse.json({ success: true, hours: CATCHUP_HOURS, submitted: urls.length, status });
  } catch (error) {
    console.error("indexnow catch-up failed", error);
    return NextResponse.json({ success: false, error: "IndexNow catch-up failed" }, { status: 500 });
  }
}
