import PageTitle from "@/components/layout/PageTitle";
import { Suspense } from "react";
import PublicRoadmapList from "@/components/roadmaps/PublicRoadmapList";
import { loadRoadmapRules } from "./loadRoadmapRules";

export default function RoadmapsPage() {
  return <main>
    <PageTitle title="다른 학생 로드맵 둘러보기" crumbs={[{ label: "찾다", href: "/find" }, { label: "다른 학생 로드맵" }]}
      description="선배와 친구들이 공개한 로드맵이에요. 마음에 드는 로드맵은 내 로드맵으로 가져갈 수 있어요." />
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-10">
    <Suspense fallback={<p role="status">로드맵을 불러오는 중…</p>}><RoadmapsContent /></Suspense>
    </div>
  </main>;
}

async function RoadmapsContent() {
  const { rules, notices } = await loadRoadmapRules();
  return <PublicRoadmapList tracks={rules.ok ? rules.data.tracks : []} notices={notices} />;
}
