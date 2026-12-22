"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import type { Track } from "@/lib/data/schemas";
import type { Roadmap, RoadmapRepository } from "@/lib/roadmap";
import { useAccountStatus } from "@/components/account/useAccountStatus";
import { ACCOUNT_UNAVAILABLE_MESSAGE } from "@/lib/db/accountView";
import { useRoadmapRepository } from "./useRoadmapRepository";
import NewRoadmapForm from "./NewRoadmapForm";
import { copyLatestRoadmap, setLatestRoadmapPublic } from "./roadmapListActions";

export default function RoadmapList({ tracks, rulesMissing }: { tracks: Track[]; rulesMissing: boolean }) {
  const repository = useRoadmapRepository();
  const { status, unavailableReason, retry } = useAccountStatus();
  const [roadmaps, setRoadmaps] = useState<Roadmap[]>([]);
  const [primaryId, setPrimaryId] = useState<string | null>(null);
  const [report, setReport] = useState<{ recovered: boolean; storageUnavailable?: true }>({ recovered: false });
  const [confirmDelete, setConfirmDelete] = useState<string | null>(null);
  const [confirmPublic, setConfirmPublic] = useState<string | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    if (!repository) return;
    const [list, primary] = await Promise.all([repository.listRoadmaps(), repository.getPrimaryRoadmapId()]);
    setRoadmaps(list); setPrimaryId(primary); setReport(repository.getLoadReport()); setLoaded(true);
  }, [repository]);
  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) void refresh().catch(() => { if (active) setError("로드맵을 불러오지 못했어요. 새로 고침해 주세요."); });
    });
    return () => { active = false; };
  }, [refresh]);

  async function mutate(action: (repo: RoadmapRepository) => Promise<void>) {
    if (!repository || busy) return;
    setBusy(true); setError("");
    try { await action(repository); await refresh(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : "로드맵을 저장하지 못했어요."); }
    finally { setBusy(false); }
  }

  async function duplicate(roadmap: Roadmap) {
    await mutate(async (repo) => {
      setError(await copyLatestRoadmap(repo, roadmap.id, () => crypto.randomUUID(), new Date()) ?? "");
    });
  }

  async function setPublic(roadmap: Roadmap, isPublic: boolean) {
    if (status !== "loggedIn") return;
    await mutate(async (repo) => {
      setError(await setLatestRoadmapPublic(repo, roadmap.id, isPublic, new Date()) ?? "");
      setConfirmPublic(null);
    });
  }

  const buttonClass = "rounded-md border px-3 py-2 text-sm focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:opacity-50";
  return <div className="grid min-w-0 gap-8" aria-busy={busy}>
    {status === "unavailable" && <div className="grid gap-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-950">
      <p>{ACCOUNT_UNAVAILABLE_MESSAGE}</p>
      {unavailableReason !== "notConfigured" && <button disabled={busy} onClick={() => void retry()} className={`${buttonClass} w-fit`}>다시 시도</button>}
    </div>}
    {rulesMissing && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">아직 학교 데이터가 없어요. 데이터가 들어오면 새 로드맵을 만들 수 있어요.</p>}
    {report.recovered && <p className="text-sm text-amber-800">저장된 로드맵 일부를 읽지 못했어요.</p>}
    {report.storageUnavailable && <p className="text-sm text-amber-800">이 브라우저에서는 저장되지 않아요.</p>}
    {error && <p role="alert" className="text-sm text-red-700">{error}</p>}
    <section className="grid min-w-0 gap-3">
      <h2 className="text-lg font-semibold">로드맵 목록</h2>
      {!loaded ? <p role="status">로드맵을 불러오는 중…</p> : roadmaps.length === 0 ? <div className="rounded-xl border border-dashed p-6 text-center"><p>아직 로드맵이 없어요</p>{tracks.some((track) => track.status === "운영") && <a href="#new-roadmap" className="mt-3 inline-block font-semibold text-emerald-800 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700">새 로드맵</a>}</div> : roadmaps.map((roadmap) => {
        const track1 = tracks.find((track) => track.track_id === roadmap.track1Id);
        const track2 = roadmap.track2Id ? tracks.find((track) => track.track_id === roadmap.track2Id) : null;
        return <article key={roadmap.id} className="grid min-w-0 gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center">
          <div className="min-w-0 break-words">
            <h3 className="font-semibold">{roadmap.name} {primaryId === roadmap.id && <span className="ml-1 rounded bg-emerald-50 px-2 py-1 text-xs text-emerald-900">대표</span>} {roadmap.isPublic && <span className="rounded bg-sky-50 px-2 py-1 text-xs text-sky-900">공개 중</span>}</h3>
            <p className="mt-1 text-sm text-slate-600">1트랙: {track1?.name ?? `${roadmap.track1Id} · 트랙 데이터 없음`}</p>
            <p className="text-sm text-slate-600">2트랙: {roadmap.track2Id ? track2?.name ?? `${roadmap.track2Id} · 트랙 데이터 없음` : "아직 미정"}</p>
            {roadmap.career && <p className="text-sm text-slate-600">희망 진로: {roadmap.career}</p>}
          </div>
          <div className="flex flex-wrap gap-2 sm:max-w-sm sm:justify-end">
            <Link href={`/plan/${roadmap.id}`} className={buttonClass}>열기</Link>
            <button disabled={busy} onClick={() => void duplicate(roadmap)} className={buttonClass}>복사하기</button>
            {primaryId !== roadmap.id && <button disabled={busy} onClick={() => void mutate((repo) => repo.setPrimaryRoadmap(roadmap.id))} className={buttonClass}>대표로 정하기</button>}
            {status === "loggedIn" ? <button disabled={busy} onClick={() => roadmap.isPublic ? void setPublic(roadmap, false) : setConfirmPublic(roadmap.id)} className={buttonClass}>{roadmap.isPublic ? "공개 취소" : "공개하기"}</button> : <Link href="/me" className={`${buttonClass} text-emerald-800`}>공개하려면 로그인하세요</Link>}
            {confirmDelete === roadmap.id ? <>
              <span className="self-center text-sm">정말 지울까요?</span>
              <button disabled={busy} onClick={() => void mutate(async (repo) => { await repo.deleteRoadmap(roadmap.id); setConfirmDelete(null); })} className={`${buttonClass} border-red-300 text-red-700`}>지우기</button>
              <button disabled={busy} onClick={() => setConfirmDelete(null)} className={buttonClass}>취소</button>
            </> : <button disabled={busy} onClick={() => setConfirmDelete(roadmap.id)} className={buttonClass}>지우기</button>}
          </div>
          {confirmPublic === roadmap.id && status === "loggedIn" && <div className="grid gap-3 rounded-lg bg-sky-50 p-4 text-sm sm:col-span-2">
            <p>공개되는 것: 트랙·희망 진로·학기별 항목 종류와 이름</p>
            <p>공개되지 않는 것: 완료 여부·메모·학점 메모·졸업 후 5년 계획·내 기본 정보</p>
            <div className="flex flex-wrap gap-2"><button disabled={busy} onClick={() => void setPublic(roadmap, true)} className={`${buttonClass} bg-emerald-800 text-white`}>공개하기</button><button disabled={busy} onClick={() => setConfirmPublic(null)} className={buttonClass}>취소</button></div>
          </div>}
        </article>;
      })}
    </section>
    <div id="new-roadmap"><NewRoadmapForm tracks={tracks} rulesMissing={rulesMissing} /></div>
  </div>;
}
