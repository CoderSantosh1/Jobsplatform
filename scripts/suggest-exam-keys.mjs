#!/usr/bin/env node
// One-time helper: suggest an `examKey` for existing posts that have none, from the organisation + exam name in the
// title (src/lib/exam-key.ts). Prints the suggestions for review; saves them only with --apply.
//
//   node scripts/suggest-exam-keys.mjs            # dry run: print a table, change nothing
//   node scripts/suggest-exam-keys.mjs --csv      # dry run as CSV (section,id,examKey,title) for a spreadsheet
//   node scripts/suggest-exam-keys.mjs --apply    # save the suggestions (only posts without an examKey)
//
// Reads MONGODB_URI from .env. Posts that already have an examKey are never changed.
import "dotenv/config";
import { MongoClient } from "mongodb";
import { suggestExamKey } from "../src/lib/exam-key.ts";

const COLLECTIONS = {
  jobs: "jobs",
  results: "results",
  "admit-cards": "admitcards",
  "answer-keys": "answerkeys",
  admissions: "admissions",
};

const apply = process.argv.includes("--apply");
const csv = process.argv.includes("--csv");
const uri = process.env.MONGODB_URI?.trim();
if (!uri) {
  console.error("MONGODB_URI is not set (add it to .env).");
  process.exit(1);
}

const client = new MongoClient(uri);
try {
  await client.connect();
  const db = client.db();
  const suggestions = [];
  for (const [section, name] of Object.entries(COLLECTIONS)) {
    const docs = await db
      .collection(name)
      .find({ $or: [{ examKey: { $exists: false } }, { examKey: null }, { examKey: "" }] })
      .project({ _id: 1, title: 1 })
      .sort({ _id: -1 })
      .toArray();
    for (const d of docs) {
      const key = suggestExamKey(d.title);
      // One-word keys ("qa", "dfghjk") come from test or junk posts, not real exams: leave those for a person.
      if (key && key.includes("-")) suggestions.push({ section, collection: name, id: d._id, key, title: d.title ?? "" });
    }
  }

  if (csv) {
    const esc = (v) => (/[",\n]/.test(String(v)) ? `"${String(v).replace(/"/g, '""')}"` : String(v));
    console.log("section,id,examKey,title");
    for (const s of suggestions) console.log([s.section, s.id, s.key, s.title].map(esc).join(","));
  } else {
    for (const s of suggestions) console.log(`${s.section.padEnd(12)} ${String(s.id)}  ${s.key.padEnd(40)}  ${s.title}`);
    // Keys shared by several posts are the clusters this creates.
    const counts = new Map();
    for (const s of suggestions) counts.set(s.key, (counts.get(s.key) ?? 0) + 1);
    const shared = [...counts].filter(([, n]) => n > 1).sort((a, b) => b[1] - a[1]);
    console.log(`\n${suggestions.length} posts without an examKey; ${shared.length} keys shared by 2+ posts.`);
    for (const [k, n] of shared.slice(0, 30)) console.log(`  ${k}: ${n} posts`);
  }

  if (!apply) {
    if (!csv) console.log("\nDry run: nothing saved. Review the keys above, then re-run with --apply.");
  } else {
    let saved = 0;
    for (const s of suggestions) {
      const res = await db
        .collection(s.collection)
        .updateOne({ _id: s.id, $or: [{ examKey: { $exists: false } }, { examKey: null }, { examKey: "" }] }, { $set: { examKey: s.key } });
      saved += res.modifiedCount;
    }
    console.log(`\nSaved examKey on ${saved} posts.`);
  }
} finally {
  await client.close();
}
