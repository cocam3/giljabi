"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Track } from "@/lib/data/schemas";
import type { Roadmap } from "@/lib/roadmap";
import { useRoadmapRepository } from "./useRoadmapRepository";
import NewRoadmapForm from "./NewRoadmapForm";

export default function RoadmapList({ tracks, rulesMissing }: { tracks: Track[]; rulesMissing: boolean }) {
  const repository = useRoadmapRepository();
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [report, setReport] = useState<{ recovered: boolean; storageUnavailable?: true }>({ recovered: false });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [error, setError] = useState("");

  const refresh = useCallback(async () => {
    if (!repository) return;
    const list = await repository.listRoadmaps();
    setRoadmaps(list);
    setPrimaryId(await repository.getPrimaryRoadmapId());
    setReport(repository.getLoadReport());
  }, [repository]);
  useEffect(() => { queueMicrotask(() => { void refresh(); }); }, [refresh]);

  async function setPrimary(id: string) {
    if (!repository) return;
    try { await repository.setPrimaryRoadmap(id); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "대표 로드맵을 정하지 못했어요."); }
  }
  async function deleteRoadmap(id: string) {
    if (!repository) return;
    try { await repository.deleteRoadmap(id); setConfirmDelete(null); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "로드맵을 지우지 못했어요."); }
  }

  return <div className="grid gap-8">
    {rulesMissing && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">아직 학교 데이터가 없어요. 데이터가 들어오면 새 로드맵을 만들 수 있어요.</p>}
    {report.recovered && <p className="text-sm text-amber-800">저장된 로드맵 일부를 읽지 못했어요.</p>}
    {report.storageUnavailable && <p className="text-sm text-amber-800">이 브라우저에서는 저장되지 않아요.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <section className="grid gap-3">
      <h2 className="text-lg font-semibold">로드맵 목록</h2>
      {roadmaps.length === 0 ? <div className="rounded-xl border border-dashed p-6 text-center"><p>아직 로드맵이 없어요</p>{tracks.some((track) => track.status === "운영") && <a href="#new-roadmap" className="mt-3 inline-block font-semibold text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">새 로드맵</a>}</div> : roadmaps.map((roadmap) => {
        const track1 = tracks.find((track) => track.track_id === roadmap.track1Id);
        const track2 = roadmap.track2Id ? tracks.find((track) => track.track_id === roadmap.track2Id) : null;
        return <article key={roadmap.id} className="grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-[1fr_auto] sm:items-center">
          <div><h3 className="font-semibold">{roadmap.name} {primaryId === roadmap.id && <span className="ml-1 rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-900">대표</span>}</h3>
            <p className="mt-1 text-sm text-slate-600">1트랙: {track1?.name ?? `${roadmap.track1Id} · 트랙 데이터 없음`}</p>
            <p className="text-sm text-slate-600">2트랙: {roadmap.track2Id ? track2?.name ?? `${roadmap.track2Id} · 트랙 데이터 없음` : "아직 미정"}</p>
            {roadmap.career && <p className="text-sm text-slate-600">희망 진로: {roadmap.career}</p>}
          </div>
          <div className="flex flex-wrap gap-2">
            <Link href={`/plan/${roadmap.id}`} className="rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">열기</Link>
            {primaryId !== roadmap.id && <button onClick={() => void setPrimary(roadmap.id)} className="rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">대표로 정하기</button>}
            {confirmDelete === roadmap.id ? <><span className="self-center text-sm">정말 지울까요?</span><button onClick={() => void deleteRoadmap(roadmap.id)} className="rounded-md border border-red-300 px-3 py-2 text-sm text-red-700 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">지우기</button><button onClick={() => setConfirmDelete(null)} className="rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">취소</button></> : <button onClick={() => setConfirmDelete(roadmap.id)} className="rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">지우기</button>}
          </div>
        </article>;
      })}
    </section>
    <div id="new-roadmap"><NewRoadmapForm tracks={tracks} rulesMissing={rulesMissing} /></div>
  </div>;
}
