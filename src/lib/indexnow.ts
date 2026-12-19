// IndexNow (Bing, Yandex, Seznam…): tell search engines a post URL changed, right after it is published or updated.
// The key comes from INDEXNOW_KEY, or DEFAULT_INDEXNOW_KEY when that is not set. An IndexNow key is public by design:
// the default one is served by the static file public/<key>.txt; a different INDEXNOW_KEY is served at /<key>.txt
// through the next.config.js rewrite → /api/indexnow-key.
// Submissions run after the response with `after()`, never throw, and never block or fail the admin's save.
import { after } from "next/server";
import { isPublicDoc } from "@/lib/content";
import { SITE_URL } from "@/lib/seo";
import { refreshPostPages } from "@/lib/refresh-pages";
import { detailPath, type Section } from "@/lib/slug";

export const INDEXNOW_ENDPOINT = "https://api.indexnow.org/indexnow";

/** Must match the file name and content of public/<key>.txt. */
const DEFAULT_INDEXNOW_KEY = "9997efaa901845575abd174e0e0af13c";

/** The configured key, if it is a valid IndexNow key (8–128 letters, digits or dashes). */
export function indexNowKey(): string | null {
  const key = process.env.INDEXNOW_KEY?.trim() || DEFAULT_INDEXNOW_KEY;
  return key && /^[a-zA-Z0-9-]{8,128}$/.test(key) ? key : null;
}

/** POST the URLs to IndexNow and log the status (200/202 = accepted). Returns the status, or null if skipped/failed. */
export async function submitToIndexNow(urls: string[]): Promise<number | null> {
  const key = indexNowKey();
  const list = [...new Set(urls)].filter((u) => u.startsWith(SITE_URL));
  if (!key || !list.length) return null;
  // Only the live site: preview and local builds would submit URLs that are not public yet.
  if (process.env.NODE_ENV !== "production" || (process.env.VERCEL_ENV && process.env.VERCEL_ENV !== "production")) {
    console.info(JSON.stringify({ event: "indexnow_skipped", reason: "not production", urls: list }));
    return null;
  }
  try {
    const res = await fetch(INDEXNOW_ENDPOINT, {
      method: "POST",
      headers: { "Content-Type": "application/json; charset=utf-8" },
      body: JSON.stringify({ host: new URL(SITE_URL).host, key, keyLocation: `${SITE_URL}/${key}.txt`, urlList: list }),
      signal: AbortSignal.timeout(8000),
    });
    console.info(JSON.stringify({ event: "indexnow_submitted", status: res.status, urls: list }));
    return res.status;
  } catch (error) {
    console.error(JSON.stringify({ event: "indexnow_failed", error: error instanceof Error ? error.message : String(error), urls: list }));
    return null;
  }
}

/**
 * Call from an admin create/update handler after a successful save. Refreshes the cached pages of the post (also for
 * drafts, so an unpublished post leaves the lists), then tells IndexNow about public posts.
 * The request to IndexNow runs after the response is sent, so the save is never slowed down or failed by it.
 */
export function notifyPostChanged(section: Section, doc: unknown): void {
  refreshPostPages(section, doc);
  try {
    const d = doc as { _id?: unknown; title?: string; status?: unknown } | null;
    if (!d?._id || !d.title || !isPublicDoc(section, d) || !indexNowKey()) return;
    const url = `${SITE_URL}${detailPath(section, { _id: d._id, title: d.title })}`;
    after(() => submitToIndexNow([url]));
  } catch (error) {
    console.error("indexnow: could not schedule submission", error);
  }
}
