import RoadmapList from "@/components/roadmap/RoadmapList";
import { loadPlanRules } from "../loadPlanRules";

export default async function PlanPage() {
  const rules = await loadPlanRules();
  return (
    <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
      <h1 className="mb-6 text-2xl font-bold">내 로드맵</h1>
      <RoadmapList tracks={rules.ok ? rules.data.tracks : []} rulesMissing={!rules.ok} />
    </main>
  );
}
