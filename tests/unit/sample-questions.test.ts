import { test } from "node:test";
import assert from "node:assert/strict";
import { pickSampleQuestions } from "../../src/lib/sample-questions.ts";
import { isPastDeadlineBy } from "../../src/lib/seo.ts";

const q = (id: string, quizId: string, text: string, correctAnswer: unknown = "1", options = ["A1", "B1", "C1", "D1"]) => ({
  _id: id,
  quizId,
  text,
  options,
  correctAnswer,
});

test("pickSampleQuestions takes questions from each test in turn", () => {
  const rows = [q("1", "a", "Qa1"), q("2", "a", "Qa2"), q("3", "b", "Qb1"), q("4", "b", "Qb2"), q("5", "c", "Qc1")];
  const out = pickSampleQuestions(rows, ["a", "b", "c"], 4);
  assert.deepEqual(out.map((x) => x.text), ["Qa1", "Qb1", "Qc1", "Qa2"]);
  assert.equal(out[0].answer, 1);
});

test("pickSampleQuestions skips invalid and repeated questions", () => {
  const rows = [
    q("1", "a", "Same question"),
    q("2", "b", "  same   QUESTION "), // repeat (spacing/case)
    q("3", "a", "Bad answer", "7"),
    q("4", "a", "No answer", ""),
    q("5", "a", "One option", "0", ["only"]),
    q("6", "a", "", "0"),
    q("7", "b", "Good one", "0"),
  ];
  const out = pickSampleQuestions(rows, ["a", "b"], 10);
  assert.deepEqual(out.map((x) => x.text), ["Same question", "Good one"]);
});

test("pickSampleQuestions ignores rows of tests not asked for and handles none", () => {
  assert.deepEqual(pickSampleQuestions([q("1", "z", "Other exam")], ["a"]), []);
  assert.deepEqual(pickSampleQuestions([], []), []);
});

test("isPastDeadlineBy counts whole days past the deadline", () => {
  const day = 24 * 60 * 60 * 1000;
  assert.equal(isPastDeadlineBy(30, new Date(Date.now() - 31 * day)), true);
  assert.equal(isPastDeadlineBy(30, new Date(Date.now() - 29 * day)), false);
  assert.equal(isPastDeadlineBy(30, undefined, new Date(Date.now() - 40 * day)), true); // falls back to the next date
  assert.equal(isPastDeadlineBy(30, "Notify Soon"), false);
});
