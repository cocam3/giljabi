import Link from "next/link";
import { Suspense } from "react";
import PublicRoadmapView from "@/components/roadmaps/PublicRoadmapView";
import { loadRoadmapRules } from "../loadRoadmapRules";

export default function PublicRoadmapPage({ params }: { params: Promise<{ id: string }> }) {
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
    <Link href="/roadmaps" className="inline-flex min-h-11 items-center rounded text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">다른 학생 로드맵 목록</Link>
    <Suspense fallback={<p role="status" className="mt-5">로드맵을 불러오는 중…</p>}><PublicRoadmapContent params={params} /></Suspense>
  </main>;
}

async function PublicRoadmapContent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { rules, notices } = await loadRoadmapRules();
  return <PublicRoadmapView key={id} roadmapId={id} courses={rules.ok ? rules.data.courses : []}
    tracks={rules.ok ? rules.data.tracks : []} rulesMissing={!rules.ok || rules.data.courses.length === 0} notices={notices} />;
}
