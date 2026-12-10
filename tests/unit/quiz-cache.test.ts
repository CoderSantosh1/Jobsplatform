// The public quiz cache: test-takers share a cached copy without answers; the admin always reads MongoDB.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const route = readFileSync(new URL("../../src/app/api/quizzes/[id]/route.ts", import.meta.url), "utf8");
const cache = readFileSync(new URL("../../src/lib/quiz-cache.ts", import.meta.url), "utf8");

test("GET /api/quizzes/:id checks admin rights before using the public cache", () => {
  const get = route.slice(route.indexOf("export async function GET"), route.indexOf("export async function PUT"));
  const admin = get.indexOf("verifyAdminAuthorization");
  const cached = get.indexOf("getPublicQuiz(");
  assert.ok(admin > 0 && cached > admin, "the admin branch must come before the cached public branch");
});

test("the cached public quiz never contains the correct answers and expires", () => {
  assert.match(cache, /withoutAnswers\(quiz\.toObject\(\)\)/);
  assert.match(cache, /revalidate: PUBLIC_QUIZ_TTL/);
  assert.match(cache, /tags: \[quizCacheTag\(id\)\]/);
});

test("editing or deleting a quiz clears its cached copy", () => {
  const put = route.slice(route.indexOf("export async function PUT"), route.indexOf("export async function DELETE"));
  const del = route.slice(route.indexOf("export async function DELETE"));
  assert.match(put, /invalidateQuizCache\(/);
  assert.match(del, /invalidateQuizCache\(/);
});
