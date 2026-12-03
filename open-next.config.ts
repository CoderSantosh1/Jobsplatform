// Cloudflare (OpenNext) config. Everything here runs on the Workers free plan:
// - ISR pages are cached in Workers KV (R2 needs billing enabled).
// - memoryQueue regenerates a page in the background once its `revalidate` time has passed
//   (without a queue, OpenNext never revalidates and pages stay stale).
// - The KV tag cache makes revalidatePath()/revalidateTag() work.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import kvIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/kv-incremental-cache";
import memoryQueue from "@opennextjs/cloudflare/overrides/queue/memory-queue";
import kvNextTagCache from "@opennextjs/cloudflare/overrides/tag-cache/kv-next-tag-cache";

export default defineCloudflareConfig({
  incrementalCache: kvIncrementalCache,
  queue: memoryQueue,
  tagCache: kvNextTagCache,
});
