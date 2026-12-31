import Link from "next/link";
import FindForm from "@/components/find/FindForm";
import PageTitle from "@/components/layout/PageTitle";
import { RulesValidationError } from "@/lib/data";
import { loadFindRules } from "@/lib/ai/find/devFallback";

export default async function FindPage() {
  "use cache";
  let loadedRules: Awaited<ReturnType<typeof loadFindRules>> | null = null;
  try { loadedRules = await loadFindRules(); }
  catch (error) {
    if (!(error instanceof RulesValidationError)) throw error;
  }
  return (
    <main>
      <PageTitle title="어떤 일을 하고 싶나요?" crumbs={[{ label: "찾다", href: "/find" }, { label: "트랙 추천" }]}
        description="희망 직무나 채용공고로 트랙을 찾고, 추천한 이유와 관련 과목을 살펴보세요." />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
      {loadedRules?.notices.map((notice) => <p key={notice} role="note" className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-950">{notice}</p>)}
      {!loadedRules && <p role="status" className="mb-4 rounded-md bg-amber-50 p-3 text-sm text-amber-950">학교 데이터를 확인하고 있어요. 잠시 뒤 다시 해 주세요.</p>}
      <FindForm courses={loadedRules?.rules.courses ?? []} tracks={loadedRules?.rules.tracks ?? []} />
      <Link href="/roadmaps" className="mt-6 inline-flex min-h-11 items-center rounded text-sm font-semibold text-hsu-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">다른 학생 로드맵 둘러보기</Link>
      </div>
    </main>
  );
}
