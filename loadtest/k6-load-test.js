// Load test for www.sarkariresultsnow.com with k6 (https://k6.io).
//
// Run:   k6 run loadtest/k6-load-test.js
// Steps: STAGE=smoke (20 users), STAGE=1k, STAGE=5k, STAGE=10k  e.g.  k6 run -e STAGE=1k loadtest/k6-load-test.js
// Only GET requests: nothing is written to the database (no login, no quiz submit, no admin).
// Stop the test (Ctrl+C) as soon as errors pass 5% or the site slows down for real visitors.

import http from "k6/http";
import { check, sleep } from "k6";

const BASE = __ENV.BASE || "https://www.sarkariresultsnow.com";

const STAGES = {
  smoke: [{ duration: "1m", target: 20 }],
  "1k": [
    { duration: "2m", target: 1000 },
    { duration: "3m", target: 1000 },
    { duration: "1m", target: 0 },
  ],
  "5k": [
    { duration: "3m", target: 5000 },
    { duration: "3m", target: 5000 },
    { duration: "1m", target: 0 },
  ],
  "10k": [
    { duration: "5m", target: 10000 },
    { duration: "3m", target: 10000 },
    { duration: "2m", target: 0 },
  ],
};

export const options = {
  stages: STAGES[__ENV.STAGE || "smoke"],
  thresholds: {
    http_req_failed: ["rate<0.01"], // fewer than 1% failed requests
    "http_req_duration{kind:page}": ["p(95)<1500"], // 95% of pages in under 1.5 s
    "http_req_duration{kind:api}": ["p(95)<2000"], // 95% of quiz API calls in under 2 s
  },
};

// Pages a normal visitor opens. Cached pages (ISR) are served by Vercel's edge cache;
// the quiz API reads MongoDB on every call, so it is the real test of the backend.
const PAGES = ["/", "/jobs", "/results", "/admit-cards", "/ssc-gd", "/rrb-ntpc", "/ctet", "/test-series"];

export function setup() {
  // Find real quiz ids from the SSC GD page so the test opens existing tests.
  const html = http.get(`${BASE}/ssc-gd`).body || "";
  const ids = [...new Set((html.match(/\/quizzes\/([a-f0-9]{24})/g) || []).map((m) => m.slice(9)))];
  return { quizIds: ids.slice(0, 10) };
}

export default function (data) {
  // 1. Open two or three normal pages, like a visitor browsing.
  for (let i = 0; i < 2 + Math.floor(Math.random() * 2); i++) {
    const path = PAGES[Math.floor(Math.random() * PAGES.length)];
    const res = http.get(`${BASE}${path}`, { tags: { kind: "page", name: path } });
    check(res, { "page 200": (r) => r.status === 200 });
    sleep(2 + Math.random() * 4); // reading time
  }

  // 2. One in three visitors opens a mock test (this loads the questions from MongoDB).
  if (data.quizIds.length && Math.random() < 0.33) {
    const id = data.quizIds[Math.floor(Math.random() * data.quizIds.length)];
    const res = http.get(`${BASE}/api/quizzes/${id}`, { tags: { kind: "api", name: "/api/quizzes/[id]" } });
    check(res, { "quiz api 200": (r) => r.status === 200 });
    sleep(5 + Math.random() * 10);
  }
}
