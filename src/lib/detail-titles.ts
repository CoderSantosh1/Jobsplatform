// Pure title/description builders for detail pages. No database imports, so unit tests can load it.
import { SITE_SHORT, TITLE_MAX, clip, displayDate, fitTitle, formatDate, isBlank, isPastDeadline } from "./seo.ts";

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
  // "Apply Online from 5 November till 25 November", "Apply by 17 Dec", "Apply Offline till 12 December"
  /\b(?:apply|register)(?:\s+(?:online|offline|now))?(?:\s+(?:from|till|until|by|to|between)\s+\d{1,2}(?:st|nd|rd|th)?\s+[A-Za-z]+(?:\s+20\d{2})?)+/gi,
  /\b(?:apply|register)\s+(?:online|offline|now)(?:\s+form)?\b!?/gi,
  // "(27 Nov 2026)", "(14–21 Dec)", "(Exam 25 Oct to 20 Nov)", "(CBT 27 Oct to 5 Dec)", "(Exam Today: 28 Nov)"
  /\(\s*(?:(?:exams?|cbt|pft|exam\s+today:?)\s+)?(?:(?:from|on|till)\s+)?\d{1,2}(?:\s*(?:[–&,-]|to)\s*\d{1,2})*\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b\.?[^()]*\)/gi,
  /\blast\s+date\s+(?:today|extended(?:\s+to\s+\d{1,2}\s+[A-Za-z]+)?|\d{1,2}\s+[A-Za-z]+)\b/gi,
  /\b(?:releasing|scheduled)\s+today\b/gi,
  /\blive\s+updates\b/gi,
  /\bonline\s+form\b/gi,
  /\b(?:check|download)\s+(?:now|here)\b!?/gi,
  /\bdirect\s+link\b/gi,
  /\s(?:at|@)\s?[a-z0-9-]+(?:\.[a-z0-9-]+)+\b/gi, // "at ctet.nic.in", "@gate2026.iitg.ac.in"
  /\b(?:out|released|declared)(?:\s+now)?\b/gi,
  /[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, // emoji
];

const TRAILING = /[\s,.;:|&(–—!-]+$|\s+(?:and|or|of|for|in|the|to|a|an|with|at|by|from|on|via|through)$/i;

function tidy(text: string): string {
  let out = text.replace(/\(\s*[–—-]?\s*\)/g, " ").replace(/\s*[–—-]\s*\)/g, ")").replace(/\(\s*[–—-]\s*/g, "(").replace(/\s+([,.;:)!])/g, "$1").replace(/\s+/g, " ").trim();
  let prev;
  do {
    prev = out;
    out = out.replace(TRAILING, "").replace(/^[\s,.;:|&–—-]+/, "").replace(/\s+[–—-]\s*(?=[,–—-]|$)/g, "").trim();
  } while (out !== prev);
  return out;
}

/** Text with every "( … )" group removed (nested groups too); an unclosed "(" drops the rest of the text. */
function dropParens(text: string): string {
  let out = "";
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    else if (depth === 0) out += ch;
  }
  return tidy(out);
}

/** True when every "(" has a matching ")". */
function balanced(text: string): boolean {
  let depth = 0;
  for (const ch of text) {
    if (ch === "(") depth++;
    else if (ch === ")" && --depth < 0) return false;
  }
  return depth === 0;
}

/** Split at " – ", " — ", " - ", ": " and " | " outside brackets. Each part keeps the separator before it. */
function topLevelParts(text: string): { sep: string; text: string }[] {
  const parts: { sep: string; text: string }[] = [];
  let depth = 0;
  let last = 0;
  let sep = "";
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "(") depth++;
    else if (ch === ")") depth = Math.max(0, depth - 1);
    if (depth) continue;
    const m = /^(?:\s[–—-]\s|:\s|\s\|\s)/.exec(text.slice(i));
    if (m && i > 0) {
      parts.push({ sep, text: text.slice(last, i).trim() });
      sep = m[0].trim() === ":" ? ": " : ` ${m[0].trim()} `;
      i += m[0].length - 1;
      last = i + 1;
    }
  }
  parts.push({ sep, text: text.slice(last).trim() });
  return parts.filter((p) => p.text);
}

/** Cut `text` to at most `max` chars at a phrase boundary (" – ", ",", " & ", " (", ":", " / "), else at a word boundary. Never leaves an open bracket. */
function cutPhrase(text: string, max: number): string {
  if (text.length <= max) return text;
  const head = text.slice(0, max + 1);
  const boundaries = [...head.matchAll(/\s[–—-]\s|,\s|\s&\s|\s\(|:\s|\s\|\s|\s\/\s/g)]
    .map((m) => m.index ?? 0)
    .filter((i) => i >= Math.min(20, max * 0.4) && i <= max)
    .filter((i) => balanced(text.slice(0, i)));
  const cut = boundaries.length ? tidy(text.slice(0, boundaries[boundaries.length - 1])) : fitTitle(text, max, "");
  return balanced(cut) ? cut : dropParens(cut);
}

// Parts after the headline that are not worth search-result space: dates, downloads, objections, links.
const SKIP_PART = /^(?:download|apply|last date|exam\b|objection|reporting|available|admit card on|cbt\s+\d|skill test|scorecard at|direct link|\d{1,2}\s+(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\b)/i;

/**
 * The short <title> for a post: organisation + post name + year + number of posts, without filler such as
 * "Recruitment Notification Out" or "Apply Online", cut at a phrase boundary (never mid-phrase, never with an
 * open bracket), with " | SRN" appended only when it still fits in 60 characters. The H1 keeps the full title.
 */
export function smartTitle(section: string, doc: AnyDoc, max = TITLE_MAX): string {
  const raw = String(doc.title ?? "").replace(/\s+/g, " ").trim();
  if (!raw) return "";
  let core = raw;
  for (const re of FILLER) core = core.replace(re, " ");
  core = tidy(core).replace(/,?\s+for\s+(\d[\d,]*\s*\+?\s*posts?)\b/i, " – $1");
  // Drop the trailing parts about downloads, dates and objections ("– Download Hall Ticket (Exam 2 to 6 November)").
  const allParts = topLevelParts(core);
  const firstSkip = allParts.findIndex((p, i) => i > 0 && SKIP_PART.test(p.text));
  if (firstSkip > 0) core = tidy(allParts.slice(0, firstSkip).map((p) => p.sep + p.text).join(""));
  const brand = ` | ${SITE_SHORT}`;

  const postsRe = /\b(?:for\s+)?(?!20\d{2}\b)(\d[\d,]*)\s*\+?\s*(?:[A-Za-z-]+\s+){0,4}?(?:posts?|vacanc(?:y|ies)|seats?)\b/i;
  const postsMatch = core.match(postsRe);
  const vacancy = section === "jobs" && !isBlank(doc.totalVacancy) ? String(doc.totalVacancy).trim() : "";
  // A clean title that already fits keeps its own word order; add the post count if the title lacks it and it fits.
  if (core.length <= max && balanced(core)) {
    const withPosts = !postsMatch && vacancy && `${core} – ${vacancy} Posts`.length <= max ? `${core} – ${vacancy} Posts` : core;
    return withPosts.length + brand.length <= max ? withPosts + brand : withPosts;
  }

  // Too long. Start from the headline (the text before the first " – ", ", " or ":" outside brackets), keep its
  // year, and add the post count at the end. A year inside a code such as "CEN 08/2026" stays where it is.
  const yearRe = /(?<![/\d-])\b20\d{2}(?:[-–]\d{2,4})?\b(?![/\d])/;
  const parts = topLevelParts(core);
  let headline = parts[0].text;
  const year = headline.match(yearRe)?.[0] ?? core.match(yearRe)?.[0] ?? "";
  // "– 281 Graduate, Diploma and ITI Apprentice Posts": a job part that starts with a number is the post count.
  const countPart = parts.slice(1).find((p) => /^\d[\d,]*\s+[A-Za-z]/.test(p.text));
  const partCount = section === "jobs" && countPart ? countPart.text.match(/^\d[\d,]*/)?.[0] ?? "" : "";
  const posts = postsMatch?.[1] ?? (vacancy || partCount);

  if (postsMatch && headline.includes(postsMatch[0])) headline = tidy(headline.replace(postsMatch[0], " "));

  let tail = posts ? ` – ${posts} Posts` : "";
  if (year && !headline.includes(year)) tail = ` ${year}${tail}`;

  if (headline.length + tail.length > max && dropParens(headline).length + tail.length <= max) headline = dropParens(headline);
  if (headline.length + tail.length > max) {
    // Still too long: take the year out so it survives the cut, cut at a phrase boundary, put the year back.
    let body = headline;
    let yearTail = tail;
    if (year && body.includes(year)) {
      body = tidy(body.replace(year, " "));
      yearTail = ` ${year}${tail}`;
    }
    // Words that can go before anything is cut.
    body = tidy(body.replace(/\bRecruitment\b/i, " ").replace(/\bExamination\b/i, "Exam"));
    const room = max - yearTail.length;
    // Keep what the page is ("Admit Card", "Result" …) when the cut would lose it.
    const kind = body.match(/\s((?:admit card|hall ticket|call letter|city intimation slip|answer key|result|merit list|score list))$/i)?.[1] ?? "";
    let cut: string;
    const yearOnly = year ? ` ${year}` : "";
    if (body.length <= room) cut = body + yearTail;
    // A name that only fits without the post count keeps its name; the description still gives the count.
    else if (posts && body.length + yearOnly.length <= max) cut = body + yearOnly;
    else if (kind && room - kind.length - 1 >= 20) cut = `${cutPhrase(body.slice(0, -kind.length - 1), room - kind.length - 1)} ${kind}${yearTail}`;
    else cut = room >= 20 ? cutPhrase(body, room) + yearTail : cutPhrase(`${body}${yearTail}`, max);
    return cut.length + brand.length <= max ? cut + brand : cut;
  }

  // Room left: add the next parts of the title while they fit, skipping dates, download and objection notes.
  let title = headline;
  for (const part of parts.slice(1)) {
    let text = part.text;
    if ((postsMatch && text.includes(postsMatch[0])) || (partCount && part === countPart)) continue;
    if (SKIP_PART.test(text)) break;
    if (!balanced(text) || text.length > max) text = dropParens(text);
    if (!text || (year && text.includes(year))) continue;
    const next = `${title}${part.sep}${text}`;
    if (next.length + tail.length > max) break;
    title = next;
  }
  const out = `${title}${tail}`;
  return out.length + brand.length <= max ? out + brand : out;
}

/** True for a job whose last date to apply is more than a day in the past. */
export function isClosedJob(section: string, doc: AnyDoc): boolean {
  return section === "jobs" && isPastDeadline(doc.lastDateApplyOnline, doc.applicationDeadline);
}

const CLOSED = " (Closed)";

function closedCandidates(title: string): string[] {
  const base = title.replace(new RegExp(` \\| ${SITE_SHORT}$`), "").replace(/\s*\(closed\)$/i, "");
  return [base, base.replace(/\s+[–—-]\s+[\d,]+\s+Posts$/i, "")];
}

function closedFitsWhole(title: string, max = TITLE_MAX): boolean {
  return closedCandidates(title).some((t) => t.length + CLOSED.length <= max);
}

/** A closed job's title with " (Closed)" in place of " | SRN", dropping the post count or cutting the name if needed. */
export function closedTitle(title: string, max = TITLE_MAX): string {
  const candidates = closedCandidates(title);
  const fit = candidates.find((t) => t.length + CLOSED.length <= max);
  return (fit ?? fitTitle(candidates[0], max - CLOSED.length, "")) + CLOSED;
}

/**
 * The final <title>: the admin's seoTitle when set (used exactly), otherwise smartTitle. A job whose last date has
 * passed says "(Closed)" so searchers know before they click; an admin seoTitle is still used exactly.
 */
export function postSeoTitle(section: string, doc: AnyDoc): string {
  const custom = typeof doc.seoTitle === "string" ? doc.seoTitle.replace(/\s+/g, " ").trim() : "";
  if (custom) return custom;
  if (isClosedJob(section, doc)) {
    // The usual short title + " (Closed)" when it fits whole (at most without the post count) …
    const usual = smartTitle(section, doc);
    if (usual && closedFitsWhole(usual)) return closedTitle(usual);
    // … otherwise a short title built with room for " (Closed)", so the year and post count survive the cut.
    const short = smartTitle(section, doc, TITLE_MAX - CLOSED.length).replace(new RegExp(` \\| ${SITE_SHORT}$`), "");
    return short ? short + CLOSED : closedTitle(usual || detailText(section, doc).title);
  }
  return smartTitle(section, doc) || detailText(section, doc).title;
}

/** The meta description: the admin's metaDescription when set, otherwise the automatic one (closed jobs say so). */
export function postMetaDescription(section: string, doc: AnyDoc): string {
  const custom = typeof doc.metaDescription === "string" ? doc.metaDescription.replace(/\s+/g, " ").trim() : "";
  if (custom) return custom;
  if (isClosedJob(section, doc)) {
    // The short title, not the full one: a full title often says "Apply Online" or "Last Date Today".
    const name = (smartTitle(section, doc) || String(doc.title ?? "")).replace(new RegExp(` \\| ${SITE_SHORT}$`), "");
    const lastDate = displayDate(doc.lastDateApplyOnline) || formatDate(doc.applicationDeadline);
    const text = `${name}: the application closed${lastDate ? ` on ${lastDate}` : ""}. Check the admit card, answer key and result.`;
    const org = doc.organization ? `${doc.organization} – ` : "";
    return `${org}${text}`.length <= META_DESCRIPTION_MAX ? `${org}${text}` : text;
  }
  return detailText(section, doc).description;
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
