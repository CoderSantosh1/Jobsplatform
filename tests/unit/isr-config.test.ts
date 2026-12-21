// Guards the ISR-write savings from 21 Dec 2026: quiz pages render per request and old instructions links
// redirect in next.config (before routing) instead of rendering a cached redirect page.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);

test("quiz instructions URLs redirect in next.config", async () => {
  const config = require("../../next.config.js");
  const redirects: { source: string; destination: string; permanent: boolean }[] = await config.redirects();
  const rule = redirects.find((r) => r.source === "/quizzes/:id/instructions");
  assert.deepEqual(rule, { source: "/quizzes/:id/instructions", destination: "/quizzes/:id", permanent: true });
  assert.equal(existsSync("src/app/quizzes/[id]/instructions/page.tsx"), false);
});

test("quiz pages are not written to the ISR cache", () => {
  const layout = readFileSync("src/app/quizzes/[id]/layout.tsx", "utf8");
  assert.match(layout, /export const dynamic = "force-dynamic";/);
  assert.doesNotMatch(layout, /export const revalidate/);
});
