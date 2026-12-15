import { test } from "node:test";
import assert from "node:assert/strict";
import { isAuthorizedCron, recentPostUrls } from "../../src/lib/indexnow-catchup.ts";

const now = new Date("2026-12-15T08:00:00Z");
const h = (hoursAgo: number) => new Date(now.getTime() - hoursAgo * 3600 * 1000);

test("recentPostUrls keeps only posts changed in the window, newest first", () => {
  const out = recentPostUrls(
    [
      { loc: "https://x/a", lastmod: h(50) },
      { loc: "https://x/b", lastmod: h(1) },
      { loc: "https://x/c", lastmod: h(48) },
      { loc: "https://x/d" },
      { loc: "https://x/e", lastmod: new Date("bad") },
      { loc: "https://x/f", lastmod: h(10) },
    ],
    now,
  );
  assert.deepEqual(out, ["https://x/b", "https://x/f", "https://x/c"]);
});

test("recentPostUrls drops repeats and respects the cap", () => {
  const entries = [
    { loc: "https://x/a", lastmod: h(1) },
    { loc: "https://x/a", lastmod: h(2) },
    { loc: "https://x/b", lastmod: h(3) },
    { loc: "https://x/c", lastmod: h(4) },
  ];
  assert.deepEqual(recentPostUrls(entries, now, 48, 2), ["https://x/a", "https://x/b"]);
});

test("isAuthorizedCron requires the bearer secret when CRON_SECRET is set", () => {
  assert.equal(isAuthorizedCron({ authorization: "Bearer s3cret", userAgent: "x" }, "s3cret"), true);
  assert.equal(isAuthorizedCron({ authorization: "Bearer wrong", userAgent: "vercel-cron/1.0" }, "s3cret"), false);
  assert.equal(isAuthorizedCron({ authorization: null, userAgent: "vercel-cron/1.0" }, "s3cret"), false);
});

test("isAuthorizedCron falls back to the Vercel cron user agent without a secret", () => {
  assert.equal(isAuthorizedCron({ authorization: null, userAgent: "vercel-cron/1.0" }, undefined), true);
  assert.equal(isAuthorizedCron({ authorization: null, userAgent: "curl/8" }, ""), false);
  assert.equal(isAuthorizedCron({ authorization: null, userAgent: null }, undefined), false);
});
