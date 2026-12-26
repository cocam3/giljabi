import Link from "next/link";
import FindForm from "@/components/find/FindForm";
import PageTitle from "@/components/layout/PageTitle";

export default function FindPage() {
  return (
    <main>
      <PageTitle title="어떤 일을 하고 싶나요?" crumbs={[{ label: "찾다", href: "/find" }, { label: "트랙 추천" }]}
        description="희망 직무나 채용공고로 트랙을 찾고, 추천한 이유와 관련 과목을 살펴보세요." />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      <FindForm />
      <Link href="/roadmaps" className="mt-6 inline-flex min-h-11 items-center rounded text-sm font-semibold text-hsu-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">다른 학생 로드맵 둘러보기</Link>
      </div>
    </main>
  );
}
