import { Suspense } from "react";
import Link from "next/link";
import { loadPlanRules } from "@/app/(plan)/loadPlanRules";
import PageTitle from "@/components/layout/PageTitle";
import { devDataNotice } from "@/lib/data";

export default function TracksPage() {
  return (
    <Suspense fallback={<main className="mx-auto max-w-6xl px-6 py-16">트랙 목록을 불러오는 중…</main>}>
      <TracksContent />
    </Suspense>
  );
}

async function TracksContent() {
  const rules = await loadPlanRules();
  return (
    <main>
      <PageTitle title="트랙 정보" crumbs={[{ label: "찾다", href: "/find" }, { label: "트랙 정보" }]}
        description="트랙마다 학년·학기별 교육과정과 관련 진로를 볼 수 있어요." />
      <div className="mx-auto max-w-6xl px-4 py-6 sm:px-8 sm:py-10">
        {!rules.ok ? (
          <p className="rounded-md bg-warn-soft p-3 text-sm text-warn">아직 학교 데이터가 없어요</p>
        ) : (
          <>
            {rules.isFake && <p role="note" className="mb-6 rounded-md bg-warn-soft p-3 text-sm text-warn">{devDataNotice}</p>}
            <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {rules.data.tracks.map((track) => {
                const count = rules.data.courses.filter((course) => course.track_id === track.track_id).length;
                return (
                  <li key={track.track_id}>
                    <Link href={`/tracks/${encodeURIComponent(track.track_id)}`} className="flex h-full flex-col rounded-md border border-line border-t-2 border-t-brand bg-white p-5 hover:border-brand focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-focus">
                      <span className="text-lg font-extrabold text-ink">{track.name}</span>
                      <span className="mt-1 text-sm text-ink-muted">{track.college} · {track.day_night} · {track.status}</span>
                      <span className="mt-3 text-sm font-bold text-brand">교육과정 {count}과목 보기 →</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </>
        )}
      </div>
    </main>
  );
}
