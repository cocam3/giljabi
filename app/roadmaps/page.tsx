import Link from "next/link";
import { Suspense } from "react";
import PublicRoadmapList from "@/components/roadmaps/PublicRoadmapList";
import { loadRoadmapRules } from "./loadRoadmapRules";

export default function RoadmapsPage() {
  return <main className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
    <Link href="/find" className="inline-flex min-h-11 items-center rounded text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-4">찾다</Link>
    <h1 className="mb-6 mt-5 text-2xl font-bold sm:text-3xl">다른 학생 로드맵 둘러보기</h1>
    <Suspense fallback={<p role="status">로드맵을 불러오는 중…</p>}><RoadmapsContent /></Suspense>
  </main>;
}

async function RoadmapsContent() {
  const { rules, notices } = await loadRoadmapRules();
  return <PublicRoadmapList tracks={rules.ok ? rules.data.tracks : []} notices={notices} />;
}
