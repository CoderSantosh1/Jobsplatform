import Link from "@/components/AppLink";
import { SECTION_LABEL } from "@/lib/content";
import type { ExamCluster } from "@/lib/exam-cluster";

/** "More on <exam>": the other posts with the same exam key (all sections) and the exam's free mock test page. */
export default function ExamClusterLinks({ cluster }: { cluster: ExamCluster | null }) {
  if (!cluster) return null;
  return (
    <section className="mt-5 rounded border border-green-700 bg-green-50/40 p-4" aria-labelledby="exam-cluster">
      <h2 id="exam-cluster" className="text-lg font-bold text-green-900 mb-2">
        More on {cluster.name}
      </h2>
      <ul className="list-disc pl-6 space-y-1">
        {cluster.posts.map((p) => (
          <li key={p.href}>
            <Link href={p.href} className="text-blue-700 hover:underline">
              {p.title}
            </Link>{" "}
            <span className="text-xs text-gray-500">({SECTION_LABEL[p.section]})</span>
          </li>
        ))}
        {cluster.testSeries && (
          <li>
            <Link href={cluster.testSeries.href} className="font-semibold text-blue-700 hover:underline">
              {cluster.testSeries.name} Mock Test
            </Link>{" "}
            <span className="text-xs text-gray-500">(Free Test Series)</span>
          </li>
        )}
      </ul>
    </section>
  );
}
