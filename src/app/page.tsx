import Home from "./pages/Home";
import { pageMetadata } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";

// Serve the home page from cache and rebuild it at most every 5 minutes.
export const revalidate = 3600;

export const metadata = pageMetadata({
  title: "Sarkari Results Now: Sarkari Result, Govt Jobs, Admit Card",
  description:
    `Latest Sarkari Result ${SITE_YEAR}, government job notifications, admit cards, answer keys, admissions and free mock tests for SSC, Railway, Bank, Police and State exams.`,
  path: "/",
});

export default function HomePage() {
  return <Home />;
}
