#!/usr/bin/env node
// Re-measures every test-series exam page from the database and refreshes src/lib/admin-data/test-series-audit.json.
//
// The audit file decides which /test-series/<category>/<exam> pages may be indexed (isTestSeriesIndexable): a page
// needs at least TEST_SERIES_INDEX_RULES.minUniquePct own questions and minRelatedPosts related posts. Before this
// script the file was a one-off snapshot, so adding exam-specific questions never changed a page's robots tag. Run it
// after editing questions (or let the weekly GitHub workflow run it) and the numbers, sitemap and robots follow.
//
// Read-only on the database. Only the JSON file is written. Usage: MONGODB_URI=... node scripts/audit-test-series.mjs
import { readFile, writeFile } from "node:fs/promises";
import mongoose from "mongoose";
import { slugify } from "../src/lib/slug.ts";
import { isTestSeriesIndexable } from "../src/lib/admin-seo-rules.ts";

const FILE = new URL("../src/lib/admin-data/test-series-audit.json", import.meta.url);
/** Same sample as the original audit: questions in an exam page's first two (newest) tests. */
const SAMPLE_TESTS = 2;

const uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  console.error("MONGODB_URI is not set.");
  process.exit(1);
}

/** Question text compared across exams: case, spacing and punctuation ignored. */
export function normaliseQuestion(text) {
  return String(text ?? "")
    .toLowerCase()
    .normalize("NFKC")
    .replace(/[\s ]+/g, " ")
    .replace(/[^\p{L}\p{N} ]+/gu, "")
    .trim();
}

function escapeRegex(text) {
  return text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

await mongoose.connect(uri);
const db = mongoose.connection.db;

// 1. Group published-or-not quizzes the same way the site does: category + subcategory names → URL slugs.
const quizzes = await db
  .collection("quizzes")
  .find({}, { projection: { category: 1, subcategory: 1, questions: 1, createdAt: 1 } })
  .sort({ createdAt: -1 })
  .toArray();

const pages = new Map(); // path -> { path, name, category, tests, sampleQuestionIds }
for (const q of quizzes) {
  const c = q.category?.trim();
  const s = q.subcategory?.trim();
  if (!c || !s) continue;
  const path = `/test-series/${slugify(c) || "all"}/${slugify(s) || "all"}`;
  const page = pages.get(path) ?? { path, name: s, category: c, tests: 0, sample: [] };
  page.tests += 1;
  if (page.sample.length < SAMPLE_TESTS) page.sample.push(...(q.questions ?? []).map(String));
  pages.set(path, page);
}

// Guard against the wrong database (for example a dev database in the GitHub secret): the live site has hundreds of
// exam pages, so finding far fewer than the audit file already lists means the numbers would be meaningless.
const knownExamRows = JSON.parse(await readFile(FILE, "utf8")).rows.filter((r) => r.type === "exam").length;
if (pages.size < knownExamRows * 0.5) {
  console.error(
    `Found only ${pages.size} exam pages in this database, but the audit file lists ${knownExamRows}. ` +
      "MONGODB_URI probably points at the wrong database (it must be the production one). Nothing was written.",
  );
  await mongoose.disconnect();
  process.exit(1);
}

// 2. Load the sampled questions' text once.
const ids = [...new Set([...pages.values()].flatMap((p) => p.sample))].map((id) => new mongoose.Types.ObjectId(id));
const textById = new Map();
for (let i = 0; i < ids.length; i += 5000) {
  const rows = await db
    .collection("questions")
    .find({ _id: { $in: ids.slice(i, i + 5000) } }, { projection: { text: 1 } })
    .toArray();
  for (const r of rows) textById.set(String(r._id), normaliseQuestion(r.text));
}

// 3. Which pages use each question text.
const pagesByText = new Map();
for (const p of pages.values()) {
  p.texts = [...new Set(p.sample.map((id) => textById.get(id)).filter(Boolean))];
  for (const t of p.texts) {
    const set = pagesByText.get(t) ?? new Set();
    set.add(p.path);
    pagesByText.set(t, set);
  }
}

// 4. Related posts: posts tagged with the exam key, or whose title mentions the exam (as the page itself shows them).
const SECTIONS = [
  ["jobs", { status: "published" }],
  ["results", {}],
  ["admitcards", {}],
  ["answerkeys", { status: { $ne: "draft" } }],
  ["admissions", { status: { $ne: "draft" } }],
];
async function relatedPosts(page) {
  const sub = page.path.split("/").pop();
  const words = page.name.split(/\s+/).filter(Boolean).map(escapeRegex).join(".*");
  const or = [{ examKey: { $regex: `^${sub}(-|$)` } }];
  if (words) or.push({ title: { $regex: words, $options: "i" } });
  const counts = await Promise.all(
    SECTIONS.map(([name, filter]) => db.collection(name).countDocuments({ ...filter, $or: or }, { limit: 50 })),
  );
  return counts.reduce((a, b) => a + b, 0);
}

// 5. Merge into the audit file. Manual verdicts (KEEP, NOINDEX, CONSOLIDATE, 404) and their reasons are kept;
//    only the measured numbers change, so an IMPROVE page becomes indexable once it clears the rules.
const file = JSON.parse(await readFile(FILE, "utf8"));
const byPath = new Map(file.rows.map((r) => [r.path, r]));
let changed = 0;
let added = 0;
for (const p of pages.values()) {
  const shared = p.texts.filter((t) => (pagesByText.get(t)?.size ?? 0) > 1).length;
  const sharedPct = p.texts.length ? +((shared / p.texts.length) * 100).toFixed(1) : null;
  const related = await relatedPosts(p);
  let row = byPath.get(p.path);
  if (!row) {
    row = {
      path: p.path,
      name: p.name,
      category: p.category,
      type: "exam",
      status: 200,
      action: "IMPROVE",
      tests: null,
      sharedPct: null,
      reusedSamples: null,
      templatePct: null,
      relatedPosts: null,
      inSitemap: false,
      inlinks: 0,
      indexable: false,
      canonicalOk: null,
      reason: "Added by the automated audit; indexable once it has enough of its own questions and a related post.",
    };
    file.rows.push(row);
    byPath.set(p.path, row);
    added += 1;
  }
  if (row.type !== "exam") continue;
  const before = JSON.stringify([row.tests, row.sharedPct, row.reusedSamples, row.relatedPosts]);
  row.tests = p.tests;
  row.sharedPct = sharedPct;
  row.reusedSamples = shared;
  row.relatedPosts = related;
  row.indexable = isTestSeriesIndexable(row);
  if (JSON.stringify([row.tests, row.sharedPct, row.reusedSamples, row.relatedPosts]) !== before) changed += 1;
}

file.auditedAt = new Date().toISOString().slice(0, 10);
file.source = "Database audit (scripts/audit-test-series.mjs): every exam page's quizzes, questions and related posts.";
file.method =
  "Shared question % = share of unique question texts in an exam page's newest 2 tests that also appear in another exam page's newest 2 tests (case, spacing and punctuation ignored). Related posts = public posts tagged with the exam key or whose title mentions the exam. Template % is from the last crawl audit. Recommendations use fixed rules; they are heuristics, not Google's indexing decisions.";

// Same one-line format as the file in the repository, so a pull request shows only the rows that changed in value.
await writeFile(FILE, JSON.stringify(file));
const indexable = file.rows.filter((r) => r.type === "exam" && isTestSeriesIndexable(r)).length;
console.log(`Audited ${pages.size} exam pages: ${changed} updated, ${added} added, ${indexable} indexable.`);
await mongoose.disconnect();
