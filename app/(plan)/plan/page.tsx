import RoadmapList from "@/components/roadmap/RoadmapList";
import Link from "next/link";
import PageTitle from "@/components/layout/PageTitle";
import { loadPlanRules } from "../loadPlanRules";
import { devDataNotice } from "@/lib/data";

export default async function PlanPage() {
  const rules = await loadPlanRules();
  return (
    <main>
      <PageTitle title="내 로드맵" crumbs={[{ label: "짜다", href: "/plan" }, { label: "내 로드맵" }]}
        description="트랙을 골라 로드맵을 만들고, 학기별로 과목과 활동을 채워요. 로드맵은 여러 개 만들어 비교할 수 있어요." />
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
      {rules.ok && rules.isFake && <p role="note" className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p>}
      <Link href="/roadmaps" className="mb-6 inline-flex min-h-11 items-center rounded text-sm font-semibold text-hsu-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">다른 학생 로드맵 둘러보기</Link>
      <RoadmapList tracks={rules.ok ? rules.data.tracks : []} rulesMissing={!rules.ok} />
      </div>
    </main>
  );
}
