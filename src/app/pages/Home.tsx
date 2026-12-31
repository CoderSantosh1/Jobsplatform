import Link from "@/components/AppLink";
import Script from "next/script";
import { BookOpen, FileText, GraduationCap, Lightbulb, Monitor, Target, type LucideIcon } from "lucide-react";
import Header from "@/components/Header";
import Footer from "@/components/Footer";
import AnnouncementBar from "@/components/ui/AnnouncementBar";
import Iconsocialmedia from "@/components/ui/iconsocialmedia";
import { connectToDatabase } from "@/lib/db";
import Job from "@/lib/models/Job";
import Result from "@/lib/models/Result";
import AdmitCard from "@/lib/models/AdmitCard";
import AnswerKey from "@/lib/models/AnswerKey";
import Admission from "@/lib/models/Admission";
import { categoryHref, getCategoryGroups } from "@/lib/quizzes";
import { detailPath } from "@/lib/slug";
import { PUBLIC_FILTER } from "@/lib/content";
import { getPostRedirects } from "@/lib/live-redirects";
import { dropRedirectedPosts } from "@/lib/post-redirects";
import { pickHomeCategories } from "@/lib/home-categories";
import { isPastDeadline, parseDate } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";


interface JobItem {
  _id: string;
  title: string;
  organization: string;
  createdAt?: string;
  lastDateApplyOnline?: string;
  applicationDeadline?: string;
}

const QUICK_LINKS = [
  { href: "/jobs", label: "Latest Jobs", hint: "Govt job notifications", cls: "bg-red-600 hover:bg-red-700" },
  { href: "/results", label: "Results", hint: "Exam results & merit lists", cls: "bg-green-700 hover:bg-green-800" },
  { href: "/admit-cards", label: "Admit Cards", hint: "Download hall tickets", cls: "bg-blue-700 hover:bg-blue-800" },
  { href: "/answer-keys", label: "Answer Keys", hint: "Check your answers", cls: "bg-purple-700 hover:bg-purple-800" },
  { href: "/admissions", label: "Admissions", hint: "University & college forms", cls: "bg-teal-700 hover:bg-teal-800" },
  { href: "/test-series", label: "Test Series", hint: "Free exam-wise mock tests", cls: "bg-amber-700 hover:bg-amber-800" },
];

interface ResultItem {
  _id: string;
  title: string;
  organization: string;
  resultDate: string;
  officalwebsites: string[];
}

interface AdmitCardItem {
  _id: string;
  title: string;
  organization: string;
  applicationDeadline: string;
}

// Exam guides shown in the home table. Each links to an exam page that has its syllabus, exam pattern and a
// free practice set (lib/exam-prep.ts), so the labels describe what the page really contains.
const EXAM_GUIDES: { href: string; title: string; detail: string; icon: LucideIcon; tone: string }[] = [
  { href: "/ssc-cgl", title: "SSC CGL Preparation", detail: "Syllabus, Exam Pattern & Practice Set", icon: BookOpen, tone: "text-red-600" },
  { href: "/rrb-ntpc", title: "Railway NTPC Preparation", detail: "Exam Pattern, Syllabus & Practice Set", icon: GraduationCap, tone: "text-gray-800" },
  { href: "/bihar-police-constable", title: "Bihar Police Preparation", detail: "Syllabus, Exam Pattern & Practice", icon: Target, tone: "text-red-600" },
  { href: "/ssc-gd", title: "SSC GD Preparation", detail: "Topic-wise Syllabus & Mock Tests", icon: Monitor, tone: "text-blue-700" },
  { href: "/bihar-stet", title: "Bihar STET Preparation", detail: "Syllabus, Exam Pattern & Practice Set", icon: FileText, tone: "text-blue-700" },
  { href: "/rrb-group-d", title: "RRB Group D Preparation", detail: "Exam Pattern, Syllabus & Practice Set", icon: Lightbulb, tone: "text-amber-500" },
];

interface AnswerKeyItem {
  _id: string;
  title: string;
  organization: string;
  content: string;
  postedDate: string;
}

interface AdmissionItem {
  _id: string;
  title: string;
  organization: string;
  content: string;
  postedDate: string;
}

const HOME_TEST_SERIES_HUBS = 8;
const HOME_POSTS = 10;

type PostLink = { href: string; title: string; expired?: boolean };

/** Three side-by-side lists of the newest posts, with a "View all" link under each. */
function PostTable({ columns }: { columns: { heading: string; href: string; more: string; items: PostLink[] }[] }) {
  const rows = Math.min(HOME_POSTS, Math.max(...columns.map((c) => c.items.length)));
  return (
    <div className="w-full overflow-x-auto hide-scrollbar">
      <table className="w-full table-fixed border-collapse border border-orange-500 text-xs sm:text-sm md:text-base">
        <thead>
          <tr className="bg-red-600 text-[#FCFCD8] font-bold">
            {columns.map((c) => (
              <th key={c.heading} className="p-2 text-center break-words whitespace-normal w-1/3">
                <h2>{c.heading}</h2>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {Array.from({ length: rows }).map((_, index) => (
            <tr key={index} className="border-t-2 border-red-500 hover:bg-[#fdfefe]">
              {columns.map((c) => {
                const item = c.items[index];
                return (
                  <td key={c.heading} className="p-2 border-x text-left align-top break-words whitespace-pre-wrap">
                    {item ? (
                      <>
                        <Link href={item.href} className="text-[#014F59] hover:underline hover:text-blue-800">
                          {item.title}
                        </Link>
                        {item.expired && (
                          <span className="ml-1 inline-block rounded bg-red-600 px-1.5 text-[11px] font-bold uppercase text-white">Expired</span>
                        )}
                      </>
                    ) : (
                      "-"
                    )}
                  </td>
                );
              })}
            </tr>
          ))}
          <tr className="hover:bg-[#FFF8CC]">
            {columns.map((c) => (
              <td key={c.heading} className="p-2 border-x text-center align-top">
                <Link href={c.href} className="text-blue-600 font-semibold hover:underline">
                  {c.more}
                </Link>
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

function toPlain<T>(value: T): T {
  return JSON.parse(JSON.stringify(value));
}

async function getHomeData() {

  await connectToDatabase();

  const [jobs, results, admitCards, answerKeys, admissions, categories] =
    await Promise.all([
      Job.find(PUBLIC_FILTER.jobs).sort({ createdAt: -1 }).select("_id title organization lastDateApplyOnline applicationDeadline").limit(11).lean(),
      Result.find(PUBLIC_FILTER.results).sort({ resultDate: -1 }).select("_id title organization").limit(11).lean(),
      AdmitCard.find(PUBLIC_FILTER["admit-cards"]).sort({ applicationDeadline: -1 }).select("_id title organization").limit(11).lean(),
      AnswerKey.find(PUBLIC_FILTER["answer-keys"]).sort({ postedDate: -1 }).select("_id title organization").limit(11).lean(),
      Admission.find(PUBLIC_FILTER.admissions).sort({ postedDate: -1 }).select("_id title organization").limit(11).lean(),
      getCategoryGroups(),
    ]);
  // Posts with an approved redirect (admin Redirect Manager) are not linked.
  const redirects = await getPostRedirects();

  return {
    jobs: dropRedirectedPosts(redirects, "jobs", toPlain(jobs) as unknown as JobItem[]),
    results: dropRedirectedPosts(redirects, "results", toPlain(results) as unknown as ResultItem[]),
    admitCards: dropRedirectedPosts(redirects, "admit-cards", toPlain(admitCards) as unknown as AdmitCardItem[]),
    answerKeys: dropRedirectedPosts(redirects, "answer-keys", toPlain(answerKeys) as unknown as AnswerKeyItem[]),
    admissions: dropRedirectedPosts(redirects, "admissions", toPlain(admissions) as unknown as AdmissionItem[]),
    // At most 8 test-series hubs on the homepage; every exam is one click away on /test-series.
    categories: pickHomeCategories(categories).slice(0, HOME_TEST_SERIES_HUBS),
  };
}

export default async function Home() {
  const { jobs, results, admitCards, answerKeys, admissions, categories } =
    await getHomeData();

  const top = (items: PostLink[]) => items.slice(0, HOME_POSTS);
  const jobLinks = top(
    jobs.map((j) => ({
      href: detailPath("jobs", j),
      title: j.title,
      expired: isPastDeadline(parseDate(j.lastDateApplyOnline) ?? parseDate(j.applicationDeadline)),
    })),
  );
  const resultLinks = top(results.map((r) => ({ href: detailPath("results", r), title: r.title })));
  const admitLinks = top(admitCards.map((a) => ({ href: detailPath("admit-cards", a), title: a.title })));
  const answerKeyLinks = top(answerKeys.map((a) => ({ href: detailPath("answer-keys", a), title: a.title })));
  const admissionLinks = top(admissions.map((a) => ({ href: detailPath("admissions", a), title: a.title })));
  const guideLinks = EXAM_GUIDES.map((g) => ({ href: g.href, title: g.title }));

  return (
    <>
      <Header />
      <Iconsocialmedia />
      <div className="bg-[#fff] min-h-screen">
        <main className="flex flex-col items-center justify-center w-full max-w-7xl mx-auto px-2 sm:px-4">
          <div className="w-full space-y-6 py-4">
            <h1 className="text-xl md:text-2xl font-bold text-center text-gray-900">
              Sarkari Result {SITE_YEAR} – Latest Govt Jobs, Results, Admit Cards &amp; Free Mock Tests
            </h1>
            <nav aria-label="Main sections" className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-6">
              {QUICK_LINKS.map((l) => (
                <Link key={l.href} href={l.href} className={`rounded-lg px-3 py-3 text-center text-white shadow transition ${l.cls}`}>
                  <span className="block text-base font-bold sm:text-lg">{l.label}</span>
                  <span className="block text-xs">{l.hint}</span>
                </Link>
              ))}
            </nav>

            {/* The newest posts come first: they are what visitors (and Google) come for. */}
            <PostTable
              columns={[
                { heading: "Latest Jobs", href: "/jobs", more: "View All Government Jobs", items: jobLinks },
                { heading: "Latest Results", href: "/results", more: "View All Exam Results", items: resultLinks },
                { heading: "Latest Admit Cards", href: "/admit-cards", more: "View All Admit Cards", items: admitLinks },
              ]}
            />

            <Script
              id="adsbygoogle-init"
              strategy="afterInteractive"
              dangerouslySetInnerHTML={{
                __html: "(adsbygoogle = window.adsbygoogle || []).push({});",
              }}
            />
            {/* Height reserved before the ad loads, so it does not push the page down (CLS); see .ad-reserve in globals.css. */}
            <div className="ad-reserve">
              <ins
                className="adsbygoogle"
                style={{ display: "block", width: "100%", maxWidth: "100%" }}
                data-ad-client="ca-pub-6447497690677792"
                data-ad-slot="3013342039"
                data-ad-format="auto"
                data-full-width-responsive="true"
              ></ins>
            </div>

            <PostTable
              columns={[
                { heading: "Answer Keys", href: "/answer-keys", more: "View All Answer Keys", items: answerKeyLinks },
                { heading: "Admissions", href: "/admissions", more: "View All Admission Updates", items: admissionLinks },
                { heading: "Exam Preparation", href: "/test-series", more: "Explore Exam Preparation", items: guideLinks },
              ]}
            />

            {categories.length > 0 && (
              <section aria-labelledby="home-test-series" className="w-full">
                <h2 id="home-test-series" className="text-lg md:text-xl font-bold text-red-800 mb-3">
                  Free Test Series by Exam Category
                </h2>
                <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {categories.map((c) => (
                    <li key={c.slug}>
                      <Link
                        href={categoryHref(c)}
                        className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-sm font-semibold text-amber-900 hover:bg-amber-100"
                      >
                        <span>{c.name}</span>
                        <span className="text-xs font-normal text-gray-600">{c.count} tests</span>
                      </Link>
                    </li>
                  ))}
                </ul>
                <p className="mt-2 text-right">
                  <Link href="/test-series" className="text-sm font-semibold text-blue-700 hover:underline">
                    All test series →
                  </Link>
                </p>
              </section>
            )}
          </div>
        </main>
      </div>

      <div className="bg-[#FFF] mb-4 mt-4">
        <div className="flex flex-col items-center justify-center bg-[#f5f7f2] w-5/14 max-w-7xl mx-auto px-4">
          <AnnouncementBar title="About Sarkari Results Now">
            <p>
              Sarkari Results Now brings together the latest government job notifications, exam results,
              admit cards, answer keys and admission updates from central and state recruitment bodies such
              as SSC, UPSC, IBPS, Railways, State PSCs and police boards. Every post lists the important
              dates, vacancy details, eligibility, application fee and a direct link to the official
              website, so you can check the facts at the source before you apply.
            </p>
            <p className="mt-3">
              Alongside job updates, we offer free timed mock tests and test series for popular exams to help
              you practise at your own pace. We are an independent portal and are not
              affiliated with any government body. Read more{' '}
              <Link href="/about" style={{ textDecoration: "underline", color: "#1a124d" }}>
                about us
              </Link>{' '}
              or{' '}
              <Link href="/contact" style={{ textDecoration: "underline", color: "#1a124d" }}>
                contact us
              </Link>
              .
            </p>
          </AnnouncementBar>
        </div>
      </div>
      <Footer />
    </>
  );
}
