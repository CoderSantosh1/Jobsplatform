import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/admin-guard";
import { listFeedback } from "@/lib/sql/feedback-store";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 25;

/** Admin inbox of test feedback. ?filter=unread|open|replied|closed|1..5 &q=search &page=0 */
export async function GET(request: Request) {
  const denied = requireAdmin(request);
  if (denied) return denied;
  const p = new URL(request.url).searchParams;
  const page = Math.max(0, Math.min(10_000, Number.parseInt(p.get("page") ?? "0", 10) || 0));
  try {
    const result = await listFeedback({ filter: p.get("filter") ?? "", q: (p.get("q") ?? "").slice(0, 100), offset: page * PAGE_SIZE, limit: PAGE_SIZE });
    return NextResponse.json({ success: true, data: { ...result, page, pages: Math.max(1, Math.ceil(result.total / PAGE_SIZE)) } });
  } catch (error) {
    console.error("Error listing feedback:", error);
    return NextResponse.json({ success: false, error: "Could not load feedback" }, { status: 500 });
  }
}
