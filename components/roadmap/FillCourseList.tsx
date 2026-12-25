"use client";

import { useEffect, useRef, useState } from "react";
import type { CoursePanelRow } from "@/lib/roadmap/panel";
import { termLabel } from "@/lib/roadmap/view";
import type { TermKey } from "@/lib/roadmap/terms";

// 실제 학교 데이터로는 한 카드에 과목이 50개 안팎이라 처음엔 조금만 보여 준다.
const FIRST_COUNT = 5;
const MORE_COUNT = 10;

export default function FillCourseList({ id, courses, shortage, terms, targetTerm, onTargetTerm, onAdd, duplicateMessage, errorMessage }: {
  id: string;
  courses: CoursePanelRow[];
  shortage: string | null;
  terms: { term: TermKey; label: string }[];
  targetTerm: TermKey;
  onTargetTerm: (term: TermKey) => void;
  onAdd: (course: CoursePanelRow) => void;
  duplicateMessage: string | null;
  errorMessage: string | null;
}) {
  const [visibleCount, setVisibleCount] = useState(FIRST_COUNT);
  const listRef = useRef<HTMLUListElement>(null);
  const focusIndex = useRef<number | null>(null);
  const hiddenCount = Math.max(0, courses.length - visibleCount);

  // [더 보기]가 사라져도 키보드 위치를 잃지 않게 새로 나온 첫 과목으로 옮긴다.
  useEffect(() => {
    if (focusIndex.current === null) return;
    listRef.current?.querySelectorAll("button")[focusIndex.current]?.focus();
    focusIndex.current = null;
  }, [visibleCount]);

  return (
    <div className="mt-3 space-y-2">
      {shortage && <p>{shortage}</p>}
      {courses.length > 0 && (
        <>
          <label htmlFor={`fill-target-term-${id}`} className="block">넣을 학기</label>
          <select id={`fill-target-term-${id}`} value={targetTerm} onChange={(event) => onTargetTerm(event.target.value as TermKey)} className="min-h-11 max-w-full rounded border border-slate-300 px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
            {terms.map(({ term, label }) => <option key={term} value={term}>{label}</option>)}
          </select>
          <ul ref={listRef} className="space-y-2">
            {courses.slice(0, visibleCount).map((course) => (
              <li key={`${course.trackId}-${course.courseCode}`} className="break-words">
                <p>{course.courseName} · {course.category} · {course.credits}학점 · 권장 {termLabel(course.recommendedTerm)}</p>
                <button type="button" aria-label={`${course.courseName} 로드맵에 넣기`} onClick={() => onAdd(course)} className="inline-flex min-h-10 items-center rounded-sm border border-brand bg-white px-3 text-sm font-bold text-brand hover:bg-brand hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
                  로드맵에 넣기
                </button>
              </li>
            ))}
          </ul>
          {hiddenCount > 0 && (
            <button type="button" onClick={() => { focusIndex.current = visibleCount; setVisibleCount(visibleCount + MORE_COUNT); }} className="inline-flex min-h-11 items-center text-hsu-800 underline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-hsu-700">
              과목 더 보기 ({hiddenCount}개 남음)
            </button>
          )}
        </>
      )}
      {duplicateMessage && <p role="status">{duplicateMessage}</p>}
      {errorMessage && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}
    </div>
  );
}
