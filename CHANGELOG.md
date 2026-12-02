# Changelog

## 2026-12-02 – SEO fixes from the 2 Dec 2026 audit (SEO_DEV_TASKS.md)

### Task 1 – Noindex weak test-series pages and drop them from the sitemap
- One rule, `isTestSeriesIndexable(row)`, with thresholds in `TEST_SERIES_INDEX_RULES` (unique questions ≥ 50 % and ≥ 1 related post, or a "Keep" category hub). It reuses the audit's metrics (`uniquePct`, `relatedPosts`, `action`); there is no second copy of that logic.
- `isTestSeriesPathIndexable(path)` drives both `noindex, follow` on `/test-series/<category>/<exam>` and `/sitemaps/test-series.xml`. With the current audit snapshot only the 19 "Keep" hubs pass, so the sitemap lists the category hubs (or the only exam page of a single-exam category) instead of about 449 URLs.
- Weak pages still return 200 and still link to their sibling exams; only their indexing changes.
- The admin Test Series SEO Audit has a new sortable "Indexable now" column (also in the CSV export), plus a line showing how many pages are indexable.
- Files: `src/lib/admin-seo-rules.ts`, `src/lib/test-series-seo.ts`, `src/lib/sitemap.ts`, `src/app/test-series/[category]/[sub]/page.tsx`, `src/app/admin/seo/test-series/page.tsx`, `tests/unit/admin-seo-rules.test.ts`.

### Task 2 – Consolidate the 6 duplicate test-series pages
- Already in the code before this change: 308 redirects for all 6 pairs in `next.config.js`, plus a migration with preview (dry run) and confirm (real run) under admin → Test Series SEO Audit → "Test-Series Consolidation". It moves quizzes by changing their category and subcategory in place, so quiz IDs, question IDs and attempts stay unchanged. No code change was needed.
- **Not done:** the migration itself was not run. It writes to the production database and needs the owner. Because the redirects are already live, the duplicate pages' tests do not appear on the kept pages until the migration runs. Quizzes whose title already exists on the kept page are skipped, so the preview's "Duplicates" column shows which tests stay where they are.

### Task 3 – Separate SEO title and meta description
- New optional fields on jobs, results, admit cards, answer keys and admissions: `seoTitle` (max 60), `metaDescription` (max 160) and `examKey` (Task 5).
- The admin create/edit forms (including the inline result and admit-card forms on `/admin/content`) have a shared "Search (SEO)" block with live character counters, a Google result preview, and the exam key.
- `<title>`, `og:title` and `twitter:title` use `seoTitle` exactly when it is set. Otherwise they use `smartTitle()`, which drops filler ("Recruitment Notification Out", "Apply Online", "Out", "Released"…), keeps organisation + post name + year + post count, cuts at a phrase boundary and adds " | SRN" only if it fits in 60 characters. The meta description uses `metaDescription` when set. The H1 is unchanged.
- The Content SEO Audit has a new filter, "No SEO title and title over 60", and now shows the title and description the page really renders.
- Files: `src/lib/detail-titles.ts`, `src/lib/seo.ts` (`exactTitle` option), `src/lib/seo-server.ts`, `src/lib/admin-seo-checks.ts`, `src/lib/admin-seo-server.ts`, `src/lib/models/*.ts`, `src/app/admin/components/SeoFields.tsx` (new), the 5 `*Form.tsx`, `ResultList.tsx`, `AdmissionList.tsx`, the other `*List.tsx` types, `src/app/admin/content/page.tsx`, `src/app/admin/seo/content/page.tsx`, `src/app/api/results/route.ts`, `tests/unit/detail-titles.test.ts`.

### Task 4 – Job post template
- Fee rows show only the two stored categories, "General / OBC / EWS" and "SC / ST" (the hard-coded "SC / ST / Female" label is gone from the table and the FAQ).
- "Important Links": "Official Notification PDF" comes first when `officialNotificationLink` is set. The homepage is always labelled "Official Website" and never "Official Notification".
- The gender row was already shown when set. The verified badge now reads "Details verified with the official notification on <date>".
- JobPosting JSON-LD now comes from `jobPostingJsonLd()`: full description, `datePosted`, `validThrough` = end of the last day in IST, `hiringOrganization.sameAs` = official website, `jobLocation` (country IN, and the city unless it is "All India"), or `TELECOMMUTE` + `applicantLocationRequirements` for remote jobs, `employmentType` (FULL_TIME unless the title says apprentice/contract/part-time), `identifier`, and `baseSalary` only for a clear monthly INR range. Expired jobs still output no JobPosting.
- Results, admit cards, answer keys and admissions use one shared `articleJsonLd()`, with the site organisation as both author and publisher.
- Files: `src/lib/structured-data.ts` (new), `src/app/jobs/[id]/page.tsx`, `src/app/results/[id]/page.tsx`, `src/components/seo/SimpleDetail.tsx`, `tests/unit/structured-data.test.ts`.

### Task 5 – Topic clusters
- An `examKey` (slug, e.g. `ssc-chsl-2026`) on every post type, editable in admin and pre-filled from the title on new posts (`suggestExamKey`).
- Every post page has a "More on <exam>" block: other public posts with the same key, plus the matching test-series page (`matchTestSeries`, which ignores merged duplicates). Posts listed there are not repeated under "Related Updates".
- Test-series exam pages show "Latest updates for the <exam> exam": posts whose key belongs to that exam come first, then title matches.
- One-time script `scripts/suggest-exam-keys.mjs`: a dry run by default (`--csv` for a spreadsheet), and `--apply` saves the keys. It only touches posts without a key and skips one-word keys.
- Files: `src/lib/exam-key.ts` (new), `src/lib/exam-cluster.ts` (new), `src/components/seo/ExamClusterLinks.tsx` (new), `src/components/quiz/ExamUpdates.tsx`, `src/lib/content.ts` (exports `MODELS`), the 3 post page files, `src/app/test-series/[category]/[sub]/page.tsx`, `tests/unit/exam-key.test.ts`.

### Task 6 – Lighter homepage and /test-series
- Homepage: latest jobs, results and admit cards (10 each) come first, then the ad, then answer keys, admissions and exam guides, then at most 8 test-series category hubs. The scrolling marquee (15 links that repeated the tables) and the client-side "Popular Exams" widget are removed. That widget sent every category and subcategory as JSON (`src/app/pages/PopularExamsClient.tsx` is deleted).
- `/test-series`: each category shows its count and its 5 biggest exams, with "All N exams →" linking to the category page, which has the full list.
- Footer: about 26 links (removed the duplicate Home and Contact links and a Facebook icon that linked to "#"; popular exams capped at 12).
- Listing pages already use ISR (`revalidate` 300/600) and server components; no list is sent twice.
- Files: `src/app/pages/Home.tsx`, `src/app/test-series/page.tsx`, `src/components/Footer.tsx`.

### Task 7 – Admin publishing checks
- The job form shows an "SEO checklist" with a tick or warning for the notification PDF link, selection process, description ≥ 250 words, last-verified date, and an SEO title when the title is over 60 characters. These are warnings only; saving and publishing still work.
- Files: `src/lib/detail-titles.ts` (`jobPublishChecks`), `src/app/admin/components/JobForm.tsx`.

### Task 8 – Analytics and Bing
- GA4 was already loaded on public pages only (never on `/admin`), through the existing `GoogleAnalytics` component. It now runs in production only and reads `NEXT_PUBLIC_GA_ID`, falling back to the existing `G-8GZPT68Z06`. I kept that component instead of `@next/third-parties/google`: it already handles the admin opt-out when someone navigates from a public page into `/admin`, and switching would add a dependency. Vercel Analytics is unchanged.
- IndexNow: set `INDEXNOW_KEY`, and the key is served at `/<key>.txt` (rewrite to `/api/indexnow-key`). Every create or update of a public job, result, admit card, answer key or admission submits its URL to `https://api.indexnow.org/indexnow` after the response, using `after()`. The status is logged as `indexnow_submitted`. Failures are only logged, and preview and local builds are skipped.
- Files: `src/lib/indexnow.ts` (new), `src/app/api/indexnow-key/route.ts` (new), `next.config.js`, the 12 create/update API routes, `src/lib/ads.ts`, `src/components/GoogleAnalytics.tsx`, `.env.example`.

### Task 9 – Redirect error and duplicate URLs
- **Not done yet:** waiting for the Search Console exports. Already in place: `/quizzes?category=…` 308-redirects to its clean `/test-series/...` URL (middleware), and every page's canonical is built from a clean path with no query string.

### Not changed
robots.txt, the post-URL Redirect Manager, live sitemap generation, 404 handling, and quiz attempt data. No page that returns 200 today was removed.

### Found along the way (not fixed)
- The database in the local `.env` contains many junk test posts ("dddd", "qa", "dfghjk"). Most of its public jobs, results, admit cards, answer keys and admissions are junk like this. If the same posts exist in production, they are thin, indexable pages and should be deleted or set to draft.
- `src/app/api/results/route.ts` (create) and other routes save the request body without schema validation on update (`findByIdAndUpdate` without `runValidators`), so the 60/160 limits are enforced by the form, not the API.
