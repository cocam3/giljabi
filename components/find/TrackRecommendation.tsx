"use client";

import { useRouter } from "next/navigation";
import { useId, useRef, useState } from "react";
import { useRoadmapRepository } from "@/components/roadmap/useRoadmapRepository";
import type { FindResponse } from "@/lib/ai/find/schemas";
import { formatCategory, formatSemester, isLinkableSource, roadmapInputFromRecommendation, type FindResultContext } from "@/lib/ai/find/view";
import { createRoadmap, RoadmapStorageError, validateNewRoadmapInput } from "@/lib/roadmap";

export default function TrackRecommendation({ recommendation, context }: { recommendation: FindResponse["recommendations"][number]; context: FindResultContext }) {
  const router = useRouter();
  const repository = useRoadmapRepository();
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const submitting = useRef(false);
  const errorId = useId();
  const input = roadmapInputFromRecommendation(recommendation, context.tab === "job" ? context.jobTitle : null);
  // 서버 후보에는 운영 중인 트랙만 있다. 검증에서 읽는 ID·상태만 전달하며
  // 응답에 없는 주야간 등 학교 정보를 만들어 채우지 않는다.
  const tracks = (recommendation.track_id.trim()
    ? [{ track_id: recommendation.track_id, status: "운영" }]
    : []) as Parameters<typeof validateNewRoadmapInput>[1];
  const validation = validateNewRoadmapInput(input, tracks);
  const validationError = validation.ok ? "" : Object.values(validation.errors).join(" ");
  const error = validationError || saveError;

  async function makeRoadmap() {
    if (!repository || !validation.ok || submitting.current) return;
    submitting.current = true;
    setSaving(true);
    setSaveError("");
    try {
      const roadmap = createRoadmap(input);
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
    <article className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 [overflow-wrap:anywhere] sm:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-sm text-slate-500">{recommendation.college}</p>
          <h3 className="mt-1 text-xl font-bold text-emerald-950">
            <a href={`/tracks/${encodeURIComponent(recommendation.track_id)}`} target="_blank" rel="noopener"
              className="inline-flex min-h-11 max-w-full items-center rounded text-emerald-800 underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-offset-2">
              <span>{recommendation.track_name}<span className="sr-only"> (새 탭)</span></span>
            </a>
          </h3>
        </div>
        <p className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-800">맞는 정도 · {recommendation.fit}</p>
      </div>
      <h4 className="mt-6 text-sm font-semibold">추천한 이유</h4>
      <ul className="mt-2 space-y-3 text-sm leading-relaxed text-slate-700">
        {recommendation.reasons.map((reason, index) => <li key={index} className="whitespace-pre-wrap">{reason.text}</li>)}
      </ul>
      <h4 className="mt-6 text-sm font-semibold">관련 과목</h4>
      {recommendation.courses.length === 0 ? <p className="mt-2 text-sm text-slate-500">아직 관련 과목 정보가 없어요.</p> : <ul className="mt-2 divide-y divide-slate-100">
        {recommendation.courses.map((course, index) => <li key={`${course.course_code}-${index}`} className="py-3">
          <p className="font-medium">{course.course_name}</p>
          <p className="mt-1 text-sm leading-relaxed text-slate-500">{formatCategory(course.category)} · {course.credits}학점<br />권장 {formatSemester(course.year, course.semester)}</p>
        </li>)}
      </ul>}
      <div className="mt-5 border-t border-slate-100 pt-4 text-xs leading-relaxed text-slate-500">
        <p>출처 · 기준일 {recommendation.as_of}</p>
        <ul className="mt-2 space-y-1">
          {recommendation.sources.map((source, index) => <li key={index}>{isLinkableSource(source)
            ? <a href={source} target="_blank" rel="noopener noreferrer" className="rounded text-emerald-800 underline underline-offset-2 focus-visible:outline-2">{source}<span className="sr-only"> (새 탭)</span></a>
            : <span>{source}</span>}</li>)}
        </ul>
      </div>
      <button type="button" onClick={() => void makeRoadmap()} disabled={!repository || !validation.ok || saving}
        aria-busy={saving} aria-describedby={error ? errorId : undefined}
        className="mt-6 min-h-12 w-full rounded-xl bg-emerald-800 px-3 py-3 text-sm font-semibold text-white hover:bg-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-emerald-700 disabled:cursor-not-allowed disabled:opacity-60">
        {saving ? "만드는 중…" : "이 트랙으로 로드맵 만들기"}
      </button>
      {error && <p id={errorId} role="alert" className="mt-3 whitespace-pre-wrap text-sm text-red-800">{error}</p>}
    </article>
  );
}
