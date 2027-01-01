import { test } from "node:test";
import assert from "node:assert/strict";
import { packQuiz, unpackQuiz } from "../../src/lib/quiz-card-data.ts";

const quiz = {
  _id: "6ad7d72fe26f0325f1350449",
  title: "DSSSB Clerk Mock Test 11 (20 Questions)",
  category: "Delhi Exams",
  subcategory: "DSSSB Clerk",
  questionCount: 20,
  totalMarks: 20,
  timeLimit: 15,
};

test("a packed quiz opens to the same card", () => {
  assert.deepEqual(unpackQuiz(packQuiz(quiz)), { ...quiz, category: "" });
});

test("the category is the tag when there is no subcategory", () => {
  assert.equal(unpackQuiz(packQuiz({ ...quiz, subcategory: "" })).subcategory, "Delhi Exams");
});

test("the packed form holds no quiz URL", () => {
  assert.ok(!JSON.stringify(packQuiz(quiz)).includes("/"));
});
