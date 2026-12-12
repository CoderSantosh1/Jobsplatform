import { permanentRedirect } from "next/navigation";

// The instructions page was removed: tests now open directly.
// Old links (search results, shared posts, bookmarks) are sent to the test with a 308.
export default async function InstructionsRedirect({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  permanentRedirect(`/quizzes/${encodeURIComponent(decodeURIComponent(id))}`);
}
