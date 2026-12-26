import { Suspense } from "react";
import Link from "next/link";
import { loadPlanRules } from "@/app/(plan)/loadPlanRules";
import PageTitle from "@/components/layout/PageTitle";
import TrackDetail from "@/components/tracks/TrackDetail";
import TrackSwitcher from "@/components/tracks/TrackSwitcher";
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
    return (
      <main className="mx-auto max-w-6xl px-6 py-16">
        {rules.isFake && <p role="note" className="mb-6 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p>}
        <p>트랙을 찾을 수 없어요</p>
        <Link href="/find" className="mt-4 inline-flex min-h-11 items-center rounded text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-4">트랙 찾기</Link>
      </main>
    );
  }
  return <>
    <PageTitle as="p" title="트랙 정보" crumbs={[{ label: "찾다", href: "/find" }, { label: "트랙 정보", href: "/tracks" }, { label: track.name }]} />
    <TrackSwitcher tracks={rules.data.tracks} currentId={track.track_id} />
    {rules.isFake && <div className="mx-auto max-w-6xl px-4 pt-6 sm:px-10"><p role="note" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{devDataNotice}</p></div>}
    <TrackDetail track={track} competencies={rules.data.competencies} courses={rules.data.courses} />
  </>;
}
