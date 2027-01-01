import { NextResponse } from "next/server";
import { connectToDatabase } from "@/lib/db";
import Job from "@/lib/models/Job";
import { isAuthorizedCron } from "@/lib/indexnow-catchup";
import { justClosed } from "@/lib/just-closed";
import { refreshPostPages } from "@/lib/refresh-pages";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Row = { _id: unknown; title?: string; lastDateApplyOnline?: Date | string; applicationDeadline?: Date | string };

/**
 * Vercel Cron (see vercel.json), once a day just after midnight IST (19:00 UTC). Job pages are cached for a day, so
 * a job whose last date ended at midnight would keep saying "Apply online open". This marks those pages as stale.
 */
export async function GET(request: Request) {
  const ok = isAuthorizedCron(
    { authorization: request.headers.get("authorization"), userAgent: request.headers.get("user-agent") },
    process.env.CRON_SECRET,
  );
  if (!ok) return NextResponse.json({ success: false, error: "Unauthorized" }, { status: 401 });

  try {
    await connectToDatabase();
    const rows = await Job.find({ status: "published" })
      .select("_id title lastDateApplyOnline applicationDeadline")
      .lean<Row[]>();
    const closed = justClosed(rows);
    for (const job of closed) refreshPostPages("jobs", job);
    console.info(JSON.stringify({ event: "close_jobs", refreshed: closed.length }));
    return NextResponse.json({ success: true, refreshed: closed.length });
  } catch (error) {
    console.error("close-jobs cron failed", error);
    return NextResponse.json({ success: false, error: "Refreshing closed jobs failed" }, { status: 500 });
  }
}
