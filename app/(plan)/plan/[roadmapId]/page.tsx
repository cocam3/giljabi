import { Suspense } from "react";
import PageTitle from "@/components/layout/PageTitle";
import { loadPlanRules } from "../../loadPlanRules";
import RoadmapEditor from "@/components/roadmap/RoadmapEditor";
import { devDataNotice } from "@/lib/data";

export default function RoadmapPage({ params }: { params: Promise<{ roadmapId: string }> }) {
  return <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16">로드맵을 불러오는 중…</main>}>
    <RoadmapContent params={params} />
  </Suspense>;
}

async function RoadmapContent({ params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const rules = await loadPlanRules();
  return <main>
    <PageTitle as="p" title="학기별 로드맵 짜기" crumbs={[{ label: "짜다", href: "/plan" }, { label: "내 로드맵", href: "/plan" }, { label: "로드맵 편집" }]} />
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
    {rules.ok && rules.isFake && <p role="note" className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p>}
    <div>
      <RoadmapEditor
        roadmapId={roadmapId}
        courses={rules.ok ? rules.data.courses : []}
        tracks={rules.ok ? rules.data.tracks : []}
        microDegrees={rules.ok ? rules.data.micro_degrees : []}
        requirements={rules.ok ? rules.data.requirements : []}
        rulesMissing={!rules.ok}
      />
    </div>
    </div>
  </main>;
}
