import PageTitle from "@/components/layout/PageTitle";
import { Suspense } from "react";
import PublicRoadmapView from "@/components/roadmaps/PublicRoadmapView";
import { loadRoadmapRules } from "../loadRoadmapRules";

export default function PublicRoadmapPage({ params }: { params: Promise<{ id: string }> }) {
  return <main>
    <PageTitle as="p" title="다른 학생 로드맵" crumbs={[{ label: "찾다", href: "/find" }, { label: "다른 학생 로드맵", href: "/roadmaps" }, { label: "로드맵 보기" }]} />
    <div className="mx-auto max-w-6xl px-4 py-8 sm:px-8">
    <Suspense fallback={<p role="status" className="mt-5">로드맵을 불러오는 중…</p>}><PublicRoadmapContent params={params} /></Suspense>
    </div>
  </main>;
}

async function PublicRoadmapContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { rules, notices } = await loadRoadmapRules();
  return <PublicRoadmapView key={id} roadmapId={id} courses={rules.ok ? rules.data.courses : []}
    tracks={rules.ok ? rules.data.tracks : []} rulesMissing={!rules.ok || rules.data.courses.length === 0} notices={notices} />;
}
