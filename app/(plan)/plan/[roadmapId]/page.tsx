import { Suspense } from "react";
import Link from "next/link";

export default function RoadmapPage({ params }: { params: Promise<{ roadmapId: string }> }) {
  return <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16">로드맵을 불러오는 중…</main>}>
    <RoadmapPlaceholder params={params} />
  </Suspense>;
}

async function RoadmapPlaceholder({ params }: { params: Promise<{ roadmapId: string }> }) {
  const { roadmapId } = await params;
  return <main className="mx-auto max-w-6xl px-6 py-16 sm:px-10">
    <Link href="/plan" className="text-sm text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">내 로드맵 목록</Link>
    <h1 className="mt-5 text-2xl font-bold">로드맵</h1>
    <p className="mt-2 text-slate-600">{roadmapId}</p>
  </main>;
}
