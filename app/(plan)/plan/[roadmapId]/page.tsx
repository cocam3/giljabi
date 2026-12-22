import { Suspense } from "react";
import Link from "next/link";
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
  return <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
    {rules.ok && rules.isFake && <p role="note" className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p>}
    <Link href="/plan" className="text-sm text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">내 로드맵 목록</Link>
    <div className="mt-5">
      <RoadmapEditor
        roadmapId={roadmapId}
        courses={rules.ok ? rules.data.courses : []}
        tracks={rules.ok ? rules.data.tracks : []}
        microDegrees={rules.ok ? rules.data.micro_degrees : []}
        requirements={rules.ok ? rules.data.requirements : []}
        rulesMissing={!rules.ok}
      />
    </div>
  </main>;
}
