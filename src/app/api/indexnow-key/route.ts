import { indexNowKey } from "@/lib/indexnow";

export const dynamic = "force-dynamic";

/** The IndexNow key file. Served at /<INDEXNOW_KEY>.txt through a rewrite in next.config.js. */
export function GET() {
  const key = indexNowKey();
  if (!key) return new Response("Not found", { status: 404 });
  return new Response(key, {
    headers: { "Content-Type": "text/plain; charset=utf-8", "Cache-Control": "public, max-age=3600", "X-Robots-Tag": "noindex" },
  });
}
