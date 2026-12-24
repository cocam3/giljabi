"use client";

import { useId, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { FindResponse } from "@/lib/ai/find/schemas";
import { roadmapInputFromRecommendations, type FindResultContext } from "@/lib/ai/find/view";
import type { Course, Track } from "@/lib/data/schemas";
import { createRoadmap, RoadmapStorageError, validateNewRoadmapInput } from "@/lib/roadmap";
import { MAX_ROADMAP_ITEMS } from "@/lib/roadmap/limits";
import { prefillRecommendedCourses } from "@/lib/roadmap/prefill";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import TrackRecommendation from "./TrackRecommendation";

export default function FindResult({ result, context, onEdit, courses, tracks }: {
  result: FindResponse;
  context: FindResultContext;
  onEdit: () => void;
  courses: Course[];
  tracks: Track[];
}) {
  const router = useRouter();
  const repository = useRoadmapRepository();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const submitting = useRef(false);
  const errorId = useId();
  const input = roadmapInputFromRecommendations(result.recommendations, context.tab === "job" ? context.jobTitle : null);
  const validation = input ? validateNewRoadmapInput(input, tracks) : null;
  let previewId = 0;
  const prefill = input && validation?.ok ? prefillRecommendedCourses(
    createRoadmap(input, { id: "prefill-preview", now: new Date(0) }),
    courses, () => `prefill-preview-${++previewId}`,
  ) : null;
  const validationError = validation && !validation.ok ? Object.values(validation.errors).join(" ") : "";
  const emptyError = prefill?.roadmap.items.length === 0 ? "추천 트랙의 교육과정 데이터가 아직 없어 과목을 채울 수 없어요." : "";
  const error = validationError || emptyError || saveError;

  async function makeCombinedRoadmap() {
    if (!repository || !input || !validation?.ok || !prefill?.roadmap.items.length || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const roadmap = {
        ...createRoadmap(input),
        items: prefill.roadmap.items.map((item) => ({ ...item, id: crypto.randomUUID() })),
      };
      await repository.saveRoadmap(roadmap);
      router.push(`/plan/${roadmap.id}`);
    } catch (cause) {
      setSaveError(cause instanceof RoadmapStorageError ? cause.message : "로드맵을 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      submitting.current = false;
      setSaving(false);
    }
  }

  return (
    <section aria-labelledby="find-result-heading" className="min-w-0 space-y-6">
      {result.notices.length > 0 && <ul aria-label="추천 안내" className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
        {result.notices.map((notice, index) => <li key={index} className="whitespace-pre-wrap break-words">{notice}</li>)}
      </ul>}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="find-result-heading" className="text-2xl font-bold">추천 트랙 <span className="text-emerald-700">{result.recommendations.length}개</span></h2>
        <button type="button" onClick={onEdit} className="min-h-11 rounded-lg px-3 py-2 text-sm font-semibold text-emerald-800 underline underline-offset-4 focus-visible:outline-2 focus-visible:outline-offset-2">다시 입력하기</button>
      </div>
      {input && <div className="grid min-w-0 gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 sm:p-6">
        <button type="button" onClick={() => void makeCombinedRoadmap()} disabled={!repository || !validation?.ok || !prefill?.roadmap.items.length || saving}
          aria-busy={saving} aria-describedby={error ? errorId : undefined}
          className="min-h-12 rounded-xl bg-emerald-800 px-5 py-4 text-lg font-bold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">
          {saving ? "만드는 중…" : "추천 1·2위로 로드맵 만들기"}
        </button>
        <ul aria-label="추천 1·2위 근거" className="min-w-0 space-y-1 text-sm text-emerald-950">
          {result.recommendations.slice(0, 2).map((recommendation, index) => <li key={recommendation.track_id} className="truncate">
            {index + 1}위 {recommendation.track_name}: {recommendation.reasons[0]?.text.split(/\r\n|[\r\n]/)[0]}
          </li>)}
        </ul>
        {prefill && <p className="text-sm text-emerald-950">두 트랙의 권장 과목 {prefill.roadmap.items.length}개를 채운 뒤 졸업요건을 확인할 수 있어요.</p>}
        {prefill && prefill.skippedCount > 0 && <p role="status" className="text-sm text-amber-950">항목은 {MAX_ROADMAP_ITEMS}개까지 저장할 수 있어 {prefill.skippedCount}개는 넣지 않아요.</p>}
        {prefill && prefill.missingTrackIds.length > 0 && <p role="status" className="text-sm text-amber-950">교육과정 데이터가 없는 트랙의 과목은 채우지 못해요.</p>}
        {error && <p id={errorId} role="alert" className="whitespace-pre-wrap text-sm text-red-800">{error}</p>}
      </div>}
      {result.extracted.length > 0 && <div className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6">
        <h3 className="font-semibold">공고에서 찾은 역량</h3>
        <ul className="mt-3 flex flex-wrap gap-2">
          {result.extracted.map((item, index) => <li key={index} className="max-w-full rounded-xl bg-slate-100 px-3 py-2 text-sm">
            <details className="break-words">
              <summary className="cursor-pointer rounded focus-visible:outline-2 focus-visible:outline-emerald-700">{item.label}<span className="ml-2 text-xs text-slate-500">인용 보기</span></summary>
              <blockquote className="mt-2 whitespace-pre-wrap text-slate-600">“{item.quote}”</blockquote>
            </details>
          </li>)}
        </ul>
      </div>}
      <div className="grid min-w-0 items-start gap-5 md:grid-cols-2">
        {result.recommendations.map((recommendation) => <TrackRecommendation key={recommendation.track_id} recommendation={recommendation} context={context} />)}
      </div>
    </section>
  );
}
