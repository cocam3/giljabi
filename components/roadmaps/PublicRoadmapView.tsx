"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import type { Course, Track } from "@/lib/data/schemas";
import { publicRoadmapSchema, type PublicRoadmap } from "@/lib/db/publicRoadmaps";
import { importPublicRoadmap } from "@/lib/db/publicRoadmapView";
import { RoadmapStorageError } from "@/lib/roadmap/repository";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import { recordImportOnce } from "./importCount";
import { buttonClass, unavailableMessage } from "./styles";
import PublicRoadmapTerms from "./PublicRoadmapTerms";
import ReportDialog from "./ReportDialog";

export default function PublicRoadmapView({ roadmapId, courses, tracks, rulesMissing, notices }: {
  roadmapId: string; courses: Course[]; tracks: Track[]; rulesMissing: boolean; notices: string[];
}) {
  const router = useRouter();
  const repository = useRoadmapRepository();
  const [source, setSource] = useState<PublicRoadmap | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");
  const [missing, setMissing] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [reportOpen, setReportOpen] = useState(false);
  const [reportMessage, setReportMessage] = useState("");
  const submitting = useRef(false);
  const savedId = useRef<string | null>(null);
  const reportTrigger = useRef<HTMLButtonElement>(null);
  const heading = useRef<HTMLHeadingElement>(null);
  const retryFocus = useRef(false);

  useEffect(() => {
    const controller = new AbortController();
    async function load() {
      if (controller.signal.aborted) return;
      setLoading(true); setLoadError(""); setMissing(false);
      try {
        const response = await fetch(`/api/roadmaps/${encodeURIComponent(roadmapId)}`, { cache: "no-store", signal: controller.signal });
        if (response.status === 404) { if (!controller.signal.aborted) setMissing(true); return; }
        if (!response.ok) throw new Error(response.status === 503 ? unavailableMessage : "로드맵을 불러오지 못했어요.");
        const parsed = publicRoadmapSchema.safeParse(await response.json());
        if (!parsed.success || parsed.data.id !== roadmapId) throw new Error("로드맵 정보를 읽지 못했어요.");
        if (!controller.signal.aborted) setSource(parsed.data);
      } catch (cause) {
        if (!controller.signal.aborted) setLoadError(cause instanceof Error && [unavailableMessage, "로드맵 정보를 읽지 못했어요."].includes(cause.message) ? cause.message : "로드맵을 불러오지 못했어요.");
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }
    queueMicrotask(() => { void load(); });
    return () => controller.abort();
  }, [roadmapId, attempt]);

  useEffect(() => {
    if (!loading && retryFocus.current) { heading.current?.focus(); retryFocus.current = false; }
  }, [loading]);

  async function importRoadmap() {
    if (!source || !repository || rulesMissing || submitting.current) return;
    if (savedId.current) { router.push(`/plan/${savedId.current}`); return; }
    submitting.current = true; setSaving(true); setSaveError("");
    try {
      const roadmap = importPublicRoadmap(source, courses, () => crypto.randomUUID(), new Date());
      await repository.saveRoadmap(roadmap);
      savedId.current = roadmap.id;
      recordImportOnce(source.id);
      router.push(`/plan/${roadmap.id}`);
      submitting.current = false; setSaving(false);
    } catch (cause) {
      setSaveError(cause instanceof RoadmapStorageError ? cause.message : "로드맵을 저장하지 못했어요. 다시 시도해 주세요.");
      submitting.current = false; setSaving(false);
    }
  }

  const trackName = (id: string | null) => id ? tracks.find((track) => track.track_id === id)?.name ?? `${id} · 트랙 데이터 없음` : "아직 미정";
  return <div className="mt-5 grid min-w-0 gap-5">
    <h1 ref={heading} tabIndex={-1} className="rounded text-2xl font-bold focus-visible:outline-2 focus-visible:outline-emerald-700">공개 로드맵 보기</h1>
    <div aria-live="polite" aria-atomic="true">{loading ? <p>로드맵을 불러오는 중…</p> : missing ? <p>공개가 끝났거나 없는 로드맵이에요</p> : null}</div>
    {loadError && <div className="grid gap-3 rounded-lg bg-red-50 p-4"><p role="alert" className="text-sm text-red-800">{loadError}</p><button type="button" onClick={() => { retryFocus.current = true; setAttempt((value) => value + 1); }} className={`${buttonClass} justify-self-start bg-white`}>다시 시도</button></div>}
    {missing && <Link href="/roadmaps" className={`${buttonClass} justify-self-start text-emerald-800`}>다른 학생 로드맵 목록</Link>}
    {!loading && !missing && !loadError && source && <>
      {source.isExample && <p className="rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-950">예시 데이터 · 실제 학생의 로드맵이 아니에요</p>}
      {notices.map((notice) => <p key={notice} className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">{notice}</p>)}
      <header className="grid min-w-0 gap-2 rounded-xl border border-slate-200 bg-white p-4 text-sm [overflow-wrap:anywhere]">
        <p className="font-semibold">{source.isExample ? "추천 조합 예시" : "학생 공개 · 작성자 익명"}</p>
        <p>희망 진로: {source.career || "아직 미정"}</p><p>1트랙: {trackName(source.track1Id)}</p><p>2트랙: {trackName(source.track2Id)}</p>
        <p className="text-slate-600">가져간 수 {source.importCount}회</p>
      </header>
      {rulesMissing && <p id="import-rules-missing" className="rounded-lg bg-amber-50 p-3 text-sm text-amber-950">학교 데이터가 없어 지금은 가져올 수 없어요</p>}
      <div className="flex flex-wrap gap-2">
        <button type="button" disabled={!repository || rulesMissing || saving} onClick={() => void importRoadmap()} aria-busy={saving}
          aria-describedby={rulesMissing ? "import-rules-missing" : undefined} className={`${buttonClass} bg-emerald-800 font-semibold text-white`}>내 로드맵으로 가져오기</button>
        <button ref={reportTrigger} type="button" onClick={() => { setReportMessage(""); setReportOpen(true); }} className={buttonClass}>신고</button>
      </div>
      <p role="status" className="text-sm text-slate-600">{saving ? "로드맵을 저장하는 중…" : reportMessage}</p>
      {saveError && <p role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-800">{saveError}</p>}
      <PublicRoadmapTerms source={source} courses={courses} rulesMissing={rulesMissing} />
      {reportOpen && <ReportDialog roadmapId={source.id} trigger={reportTrigger} onClose={() => setReportOpen(false)} onReported={() => setReportMessage("알려 주셔서 고마워요. 관리자가 확인할게요.")} />}
    </>}
  </div>;
}
