"use client";

import type { CoursePanelRow } from "@/lib/roadmap/panel";
import { termLabel } from "@/lib/roadmap/view";
import type { TermKey } from "@/lib/roadmap/terms";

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
  return (
    <div className="mt-3 space-y-2">
      {shortage && <p>{shortage}</p>}
      {courses.length > 0 && (
        <>
          <label htmlFor={`fill-target-term-${id}`} className="block">넣을 학기</label>
          <select id={`fill-target-term-${id}`} value={targetTerm} onChange={(event) => onTargetTerm(event.target.value as TermKey)} className="min-h-11 max-w-full rounded border border-slate-300 px-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
            {terms.map(({ term, label }) => <option key={term} value={term}>{label}</option>)}
          </select>
          <ul className="space-y-2">
            {courses.map((course) => (
              <li key={`${course.trackId}-${course.courseCode}`} className="break-words">
                <p>{course.courseName} · {course.category} · {course.credits}학점 · 권장 {termLabel(course.recommendedTerm)}</p>
                <button type="button" aria-label={`${course.courseName} 로드맵에 넣기`} onClick={() => onAdd(course)} className="inline-flex min-h-11 items-center rounded border border-emerald-800 px-3 text-emerald-900 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700">
                  로드맵에 넣기
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      {duplicateMessage && <p role="status">{duplicateMessage}</p>}
      {errorMessage && <p role="alert" className="text-sm text-red-700">{errorMessage}</p>}
    </div>
  );
}
