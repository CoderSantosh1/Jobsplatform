import SectionList from "@/components/seo/SectionList";
import { pageMetadata } from "@/lib/seo";
import { SITE_YEAR } from "@/lib/site-year";

export const revalidate = 3600;

export const metadata = pageMetadata({
  title: `Answer Key ${SITE_YEAR} – Download Official PDF`,
  description:
    `Download official answer keys ${SITE_YEAR} for SSC, Railway, Bank, Police and State exams, check your score and raise objections.`,
  path: "/answer-keys",
});

export default function Page() {
  return (
    <SectionList
      section="answer-keys"
      heading={`Answer Key ${SITE_YEAR} – Official Answer Keys`}
      intro="Official provisional and final answer keys for government recruitment exams. Check your expected score and raise objections before the last date."
    />
  );
}
