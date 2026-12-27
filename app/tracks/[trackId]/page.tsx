import { Suspense } from "react";
import { notFound } from "next/navigation";
import { loadPlanRules } from "@/app/(plan)/loadPlanRules";
import TrackDetail from "@/components/tracks/TrackDetail";
import { devDataNotice } from "@/lib/data";

export default function TrackPage({ params }: { params: Promise<{ trackId: string }> }) {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16">트랙 정보를 불러오는 중…</main>}>
      <TrackContent params={params} />
    </Suspense>
  );
}

async function TrackContent({ params }: { params: Promise<{ trackId: string }> }) {
  const { trackId } = await params;
  const rules = await loadPlanRules();
  if (!rules.ok) {
    return <main className="mx-auto max-w-6xl px-6 py-16">아직 학교 데이터가 없어요</main>;
  }
  const track = rules.data.tracks.find((item) => item.track_id === trackId);
  if (!track) {
    notFound();
  }
  return <>
    {rules.isFake && <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-10"><p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p></div>}
    <TrackDetail track={track} competencies={rules.data.competencies} courses={rules.data.courses} />
  </>;
}
