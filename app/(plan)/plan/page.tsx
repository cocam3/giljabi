import RoadmapList from "@/components/roadmap/RoadmapList";
import Link from "next/link";
import { loadPlanRules } from "../loadPlanRules";

export default async function PlanPage() {
  const rules = await loadPlanRules();
  return (
    <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
      <h1 className="mb-6 text-2xl font-bold">내 로드맵</h1>
      <Link href="/roadmaps" className="mb-6 inline-flex min-h-11 items-center rounded text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">다른 학생 로드맵 둘러보기</Link>
      <RoadmapList tracks={rules.ok ? rules.data.tracks : []} rulesMissing={!rules.ok} />
    </main>
  );
}
