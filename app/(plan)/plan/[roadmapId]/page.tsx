import { Suspense } from "react";
import { loadPlanRules } from "../../loadPlanRules";
import RoadmapEditor from "@/components/roadmap/RoadmapEditor";
import { devDataNotice } from "@/lib/data";

type PageProps = { params: Promise<{ roadmapId: string }>; searchParams: Promise<{ from?: string | string[] }> };

export default function RoadmapPage({ params, searchParams }: PageProps) {
  return <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16">로드맵을 불러오는 중…</main>}>
    <RoadmapContent params={params} searchParams={searchParams} />
  </Suspense>;
}

async function RoadmapContent({ params, searchParams }: PageProps) {
  const [{ roadmapId }, { from }] = await Promise.all([params, searchParams]);
  const rules = await loadPlanRules();
  return <main>
    <div className="mx-auto max-w-6xl px-4 py-4 sm:px-8 sm:py-8">
    {rules.ok && rules.isFake && <p role="note" className="mb-6 rounded-md bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p>}
    <div>
      <RoadmapEditor
        roadmapId={roadmapId}
        courses={rules.ok ? rules.data.courses : []}
        tracks={rules.ok ? rules.data.tracks : []}
        microDegrees={rules.ok ? rules.data.micro_degrees : []}
        requirements={rules.ok ? rules.data.requirements : []}
        rulesMissing={!rules.ok}
        filledFromFind={from === "find"}
      />
    </div>
    </div>
  </main>;
}
