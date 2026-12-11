import { Suspense } from "react";
import { loadPlanRules } from "@/app/(plan)/loadPlanRules";
import CheckScreen from "@/components/roadmap/CheckScreen";
import { JUDGEMENT_NOT_READY } from "@/lib/roadmap/checkView";

export default function CheckPage({ params }: { params: Promise<{ roadmapId: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">불러오는 중…</main>}>
      <CheckContent params={params} />
    </Suspense>
  );
}

async function CheckContent({ params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  const rules = await loadPlanRules();

  return (
    <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
      <CheckScreen
        roadmapId={roadmapId}
        courses={rules.ok ? rules.data.courses : []}
        microDegrees={rules.ok ? rules.data.micro_degrees : []}
        tracks={rules.ok ? rules.data.tracks : []}
        requirements={rules.ok ? rules.data.requirements : []}
        rulesMissing={!rules.ok}
        judgement={JUDGEMENT_NOT_READY}
      />
    </main>
  );
}
