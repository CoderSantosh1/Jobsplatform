// Pure title/description builders for detail pages. No database imports, so unit tests can load it.
import { SITE_SHORT, TITLE_MAX, clip, displayDate, fitTitle, formatDate, isBlank } from "./seo.ts";

/* eslint-disable @typescript-eslint/no-explicit-any */
type AnyDoc = Record<string, any>;

/** Append `suffix` to `title` only when it still leaves room for " | SRN" within the title limit. */
export function withSuffix(title: string, suffix: string, max = TITLE_MAX - 6): string {
  if (!suffix) return title;
  const lower = title.toLowerCase();
  if (suffix.toLowerCase().split(/\W+/).filter(Boolean).every((w) => lower.includes(w))) return title;
  return `${title}${suffix}`.length <= max ? `${title}${suffix}` : title;
}

export function detailText(section: string, doc: AnyDoc): { title: string; description: string } {
  const title = String(doc.title ?? "").replace(/\s+/g, " ").trim();
  const org = doc.organization ? `${doc.organization}: ` : "";

  switch (section) {
    case "jobs": {
      const vacancy = isBlank(doc.totalVacancy) ? "" : String(doc.totalVacancy).trim();
      const lastDate = displayDate(doc.lastDateApplyOnline) || formatDate(doc.applicationDeadline);
      const t = withSuffix(withSuffix(title, vacancy ? ` – ${vacancy} Posts` : ""), lastDate ? `, Last Date ${lastDate}` : "");
      const parts = [`${org}${title}`, vacancy && `${vacancy} posts`, lastDate && `last date ${lastDate}`].filter(Boolean);
      return {
        title: withSuffix(t, " – Apply Online"),
        description: `${parts.join(", ")}. Check eligibility, age limit, application fee, important dates and the official apply link.`,
      };
    }
    case "results":
      return {
        title: withSuffix(title, " – Direct Link"),
        description: `${org}${title}${doc.resultDate ? ` declared on ${formatDate(doc.resultDate)}` : ""}. Check how to download the result, the direct link and the next selection stage.`,
      };
    case "admit-cards":
      return {
        title: withSuffix(title, " – Download"),
        description: `${org}${title}. Download the admit card / hall ticket from the official link and check exam date, venue and instructions.`,
      };
    case "answer-keys":
      return {
        title: withSuffix(title, " – Download PDF"),
        description: `${org}${title}. Download the official answer key PDF, check your score and raise objections before the deadline.`,
      };
    case "admissions":
      return {
        title,
        description: `${org}${title}${doc.applicationDeadline ? `, last date ${formatDate(doc.applicationDeadline)}` : ""}. Check eligibility, application process and the official link.`,
      };
    case "quizzes": {
      const facts = [doc.timeLimit && `${doc.timeLimit} minutes`, doc.totalMarks && `${doc.totalMarks} marks`].filter(Boolean);
      return {
        title: withSuffix(title, " – Free Mock Test"),
        description: `${clip(doc.description, 110)}${facts.length ? ` (${facts.join(", ")})` : ""}. Attempt this free online mock test with a timer and answers.`,
      };
    }
    default:
      return { title, description: doc.description ?? "" };
  }
}

/** Admin limits for the optional per-post SEO fields. */
export const SEO_TITLE_MAX = TITLE_MAX;
export const META_DESCRIPTION_MAX = 160;

// Words that add nothing in a search result. Longest phrases first.
const FILLER = [
  /\brecruitment\s+notification\s+(?:out|released|pdf)\b/gi,
  /\bnotification\s+(?:out|released|pdf)(?:\s+now)?\b/gi,
  /\b(?:apply|register)\s+(?:online|now)\b/gi,
  /\bonline\s+form\b/gi,
  /\b(?:check|download)\s+(?:now|here)\b/gi,
  /\bdirect\s+link\b/gi,
  /\b(?:out|released|declared)(?:\s+now)?\b/gi,
];

const TRAILING = /[\s,.;:|&(–—-]+$|\s+(?:and|or|of|for|in|the|to|a|an|with|at|by|from|on)$/i;

function tidy(text: string): string {
  let out = text.replace(/\(\s*\)/g, " ").replace(/\s+([,.;:)])/g, "$1").replace(/\s+/g, " ").trim();
  let prev;
  do {
    prev = out;
    out = out.replace(TRAILING, "").replace(/^[\s,.;:|&–—-]+/, "").trim();
  } while (out !== prev);
  return out;
}

/** Cut `text` to at most `max` chars at a phrase boundary (" – ", ",", " & ", " (", ":"), else at a word boundary. */
function cutPhrase(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const boundaries = [...head.matchAll(/\s[–—-]\s|,\s|\s&\s|\s\(|:\s|\s\|\s|\s\/\s/g)]
    .map((m) => m.index ?? 0)
    .filter((i) => i >= Math.min(20, max * 0.4) && i <= max);
  if (boundaries.length) return tidy(text.slice(0, boundaries[boundaries.length - 1]));
  return fitTitle(text, max, "");
}

/**
 * The short <title> for a post: organisation + post name + year + number of posts, without filler such as
 * "Recruitment Notification Out" or "Apply Online", cut at a phrase boundary (never mid-phrase), with " | SRN"
 * appended only when it still fits in 60 characters. The H1 keeps the full title.
 */
export function smartTitle(section: string, doc: AnyDoc, max = TITLE_MAX): string {
  const raw = String(doc.title ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  let core = raw;
  for (const re of FILLER) core = core.replace(re, " ");
  core = tidy(core).replace(/,?\s+for\s+(\d[\d,]*\s*\+?\s*posts?)\b/i, " – $1");
  const brand = ` | ${SITE_SHORT}`;

  const postsMatch = core.match(/\b(?:for\s+)?(\d[\d,]*)\s*\+?\s*(?:posts?|vacanc(?:y|ies)|seats?)\b/i);
  const vacancy = section === "jobs" && !isBlank(doc.totalVacancy) ? String(doc.totalVacancy).trim() : "";
  // A clean title that already fits keeps its own word order; add the post count if the title lacks it and it fits.
  if (core.length <= max) {
    const withPosts = !postsMatch && vacancy && `${core} – ${vacancy} Posts`.length <= max ? `${core} – ${vacancy} Posts` : core;
    return withPosts.length + brand.length <= max ? withPosts + brand : withPosts;
  }

  // Too long: pull the year and post count out so they survive the cut, then add them back at the end.
  // A year inside a code such as "CEN 08/2026" stays where it is.
  const year = core.match(/(?<![/\d])\b20\d{2}(?:[-–]\d{2,4})?\b/)?.[0] ?? "";
  const posts = postsMatch?.[1] ?? vacancy;
  if (year) core = core.replace(year, " ");
  if (postsMatch) core = core.replace(postsMatch[0], " ");
  core = tidy(core);

  const tail = `${year ? ` ${year}` : ""}${posts ? ` – ${posts} Posts` : ""}`;
  const room = max - tail.length;
  const body = room >= 20 ? cutPhrase(core, room) + tail : cutPhrase(`${core}${tail}`, max);
  return body.length + brand.length <= max ? body + brand : body;
}

/** The final <title>: the admin's seoTitle when set (used exactly), otherwise smartTitle. */
export function postSeoTitle(section: string, doc: AnyDoc): string {
  const custom = typeof doc.seoTitle === "string" ? doc.seoTitle.replace(/\s+/g, " ").trim() : "";
  return custom || smartTitle(section, doc) || detailText(section, doc).title;
}

/** The meta description: the admin's metaDescription when set, otherwise the automatic one. */
export function postMetaDescription(section: string, doc: AnyDoc): string {
  const custom = typeof doc.metaDescription === "string" ? doc.metaDescription.replace(/\s+/g, " ").trim() : "";
  return custom || detailText(section, doc).description;
}

/** Minimum words in a job description before the admin checklist stops warning. */
export const JOB_DESCRIPTION_MIN_WORDS = 250;

export type PublishCheck = { key: string; label: string; ok: boolean };

/**
 * Pre-publish SEO checklist for a job (warnings only; publishing is never blocked): official notification link,
 * selection process, description length, last-verified date, and an SEO title when the title is over 60 characters.
 */
export function jobPublishChecks(job: AnyDoc): PublishCheck[] {
  const words = String(job.description ?? "").trim().split(/\s+/).filter(Boolean).length;
  const title = String(job.title ?? "").replace(/\s+/g, " ").trim();
  const filled = (v: unknown) => !isBlank(v);
  return [
    { key: "notification", label: "Official notification PDF link added", ok: filled(job.officialNotificationLink) },
    { key: "selection", label: "Selection process filled in", ok: filled(job.selectionProcess) },
    { key: "description", label: `Description has ${JOB_DESCRIPTION_MIN_WORDS}+ words (now ${words})`, ok: words >= JOB_DESCRIPTION_MIN_WORDS },
    { key: "verified", label: "Last verified date set", ok: filled(job.lastVerifiedAt) },
    {
      key: "seo-title",
      label: title.length > TITLE_MAX ? `SEO title set (title is ${title.length} chars)` : "Title fits in 60 characters",
      ok: title.length <= TITLE_MAX || filled(job.seoTitle),
    },
  ];
}
