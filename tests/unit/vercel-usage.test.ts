// Guards for Vercel's free plan: no automatic link prefetching, and admin writes refresh the hour-long page cache.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const src = fileURLToPath(new URL("../../src", import.meta.url));
const files = (readdirSync(src, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f));
const read = (f: string) => readFileSync(join(src, f), "utf8");

test("only AppLink imports next/link, and it does not prefetch by default", () => {
  const direct = files.filter((f) => /from ['"]next\/link['"]/.test(read(f)));
  assert.deepEqual(direct.map((f) => f.replace(/\\/g, "/")), ["components/AppLink.tsx"]);
  assert.match(read("components/AppLink.tsx"), /prefetch = false/);
});

test("no public page is rebuilt more than once an hour", () => {
  for (const f of files) {
    const m = read(f).match(/export const revalidate = (\d+)/);
    if (m) assert.ok(Number(m[1]) >= 3600, `${f} revalidates every ${m[1]}s`);
  }
});

test("every handler that deletes a post refreshes its pages", () => {
  for (const f of files.filter((f) => f.endsWith("route.ts"))) {
    if (/(Job|Result|AdmitCard|AnswerKey|Admission)\.findByIdAndDelete/.test(read(f))) assert.match(read(f), /refreshPostPages\(/, f);
  }
});
