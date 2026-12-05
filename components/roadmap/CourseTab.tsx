"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Course, Track } from "@/lib/data/schemas";
import type { Roadmap } from "@/lib/roadmap/schema";
import { coursePanelRows, type CoursePanelRow } from "@/lib/roadmap/panel";
import type { TermKey } from "@/lib/roadmap/terms";
import { termLabel } from "@/lib/roadmap/view";
import OtherCourseForm from "./OtherCourseForm";
import NewItemHandle from "./NewItemHandle";

export default function CourseTab({ courses, tracks, roadmap, targetTerm, rulesMissing, onAddCourse, onAddOther }: {
  courses: Course[]; tracks: Track[]; roadmap: Roadmap; targetTerm: TermKey; rulesMissing: boolean;
  onAddCourse: (row: CoursePanelRow) => boolean | Promise<boolean>; onAddOther: (input: { name: string; credits: number }) => boolean | Promise<boolean>;
}) {
  const [query, setQuery] = useState("");
  const [lastAddedCourseCode, setLastAddedCourseCode] = useState<string | null>(null);
  const focusedCourseCode = useRef<string | null>(null);
  const groups = useMemo(() => coursePanelRows(courses, roadmap, { targetTerm, query }), [courses, roadmap, targetTerm, query]);
  useEffect(() => {
    if (!lastAddedCourseCode || focusedCourseCode.current === lastAddedCourseCode) return;
    const addedRow = groups.flatMap((group) => group.rows).find((row) => row.courseCode === lastAddedCourseCode && row.existingTerm);
    if (!addedRow) return;
    document.getElementById(`course-exists-${addedRow.trackId}-${addedRow.courseCode}`)?.focus();
    focusedCourseCode.current = lastAddedCourseCode;
  }, [groups, lastAddedCourseCode]);
  return <div className="grid min-w-0 gap-4">
    <label className="grid gap-1 text-sm">과목 검색<input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="과목 이름이나 코드로 찾기" className="min-w-0 rounded border border-slate-300 px-3 py-2" /></label>
    {rulesMissing ? <p className="rounded bg-amber-50 p-3 text-sm text-amber-950">아직 학교 데이터가 없어요</p> : groups.map((group, index) => {
      const track = tracks.find((entry) => entry.track_id === group.trackId);
      return <section key={group.trackId} className="grid min-w-0 gap-2">
        <h3 className="font-semibold">{index === 0 ? "1트랙" : "2트랙"} 교육과정 · {track?.name ?? group.trackId}</h3>
        {!group.hasData ? <p className="text-sm text-slate-600">이 트랙 교육과정 데이터가 아직 없어요</p> : group.rows.length === 0 ? <p className="text-sm text-slate-600">검색 결과가 없어요</p> : group.rows.map((row) => <article key={`${row.trackId}-${row.courseCode}`} className="grid min-w-0 gap-2 rounded-lg border border-slate-200 p-3 sm:grid-cols-[minmax(0,1fr)_auto] sm:items-center lg:grid-cols-[auto_minmax(0,1fr)_auto]">
          {row.existingTerm ? <span aria-hidden="true" className="hidden size-6 lg:block" /> : <NewItemHandle id={`new:course:${row.trackId}:${row.courseCode}`} data={{ kind: "new", source: "course", row, displayName: row.courseName }} label={`${row.courseName} 끌어서 넣기`} />}
          <div className="min-w-0"><p className="break-words text-sm font-semibold">{row.courseName}</p><p className="break-all text-xs text-slate-600">{row.courseCode} · <span title={{ 전기: "전공기초", 전필: "전공필수", 전선: "전공선택" }[row.category]}>{row.category}</span> · {row.credits}학점</p><p className="text-xs text-slate-600">{termLabel(row.recommendedTerm)} 권장{row.recommendedForTarget && <span className="ml-2 font-semibold text-emerald-800">이 학기 권장</span>}{row.shared && <span className="ml-2">두 트랙 공통</span>}</p></div>
          {row.existingTerm ? <p id={`course-exists-${row.trackId}-${row.courseCode}`} tabIndex={lastAddedCourseCode === row.courseCode ? -1 : undefined} className="text-xs text-slate-600">{termLabel(row.existingTerm)}에 있어요</p> : <button type="button" onClick={async () => { focusedCourseCode.current = null; if (await onAddCourse(row)) setLastAddedCourseCode(row.courseCode); }} className="rounded border border-emerald-800 px-3 py-2 text-sm font-semibold text-emerald-900">넣기</button>}
        </article>)}
      </section>;
    })}
    <OtherCourseForm onAdd={onAddOther} />
  </div>;
}
